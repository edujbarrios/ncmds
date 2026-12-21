(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const editor = $('markdown'), status = $('status'), preview = $('preview');
  const metadataInputs = [...document.querySelectorAll('[data-meta]')];
  let token = location.hash.slice(1);
  try {
    if (token) sessionStorage.setItem('ncmds-studio-token', token);
    else token = sessionStorage.getItem('ncmds-studio-token') || '';
  } catch {}
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  let docs = [], current = null, dirty = false, metaChanges = {}, settings = null;
  let visualMode = false, visualGeneration = 0, visualPrefix = '', visualBlocks = [];
  let gitState = null, gitRunning = false;
  let previewTimer, generation = 0, pathMode = 'new', buildMode = 'static', busy = false;
  function show(message, error = false) { status.textContent = message; status.classList.toggle('error', error); }
  async function api(endpoint, method = 'GET', body) {
    const response = await fetch('/api/' + endpoint, {
      method, headers: { Authorization: 'Bearer ' + token, ...(body ? {'Content-Type':'application/json'} : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.output || 'Request failed (' + response.status + ')');
    return data;
  }
  function guard() { return !dirty || window.confirm('Discard unsaved document changes?'); }
  function updateControls() {
    editor.disabled = !current || busy;
    $('save-button').disabled = !current || !dirty || busy;
    $('move-button').disabled = !current || busy;
    $('delete-button').disabled = !current || busy;
    $('new-button').disabled = busy;
    $('save-state').textContent = current ? dirty ? 'Unsaved changes' : 'Saved to disk' : '';
    document.querySelectorAll('.toolbar button').forEach(button => button.disabled = !current || busy);
    $('visual-mode').disabled = !current || busy;
    $('markdown-mode').disabled = busy;
    $('visual-blocks').querySelectorAll('button,textarea').forEach(el => el.disabled = !current || busy);
    metadataInputs.forEach(input => input.disabled = !current || busy || !!current.metadataError);
    $('word-count').textContent = (editor.value.trim().match(/\S+/g) || []).length + ' words';
  }
  function renderList() {
    const filter = $('filter').value.toLowerCase();
    $('documents').replaceChildren();
    for (const name of docs.filter(name => name.toLowerCase().includes(filter))) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'doc-item'; button.dataset.path = name;
      const parts = name.split('/');
      const file = document.createElement('span'); file.textContent = parts.pop();
      button.append(file);
      if (parts.length) { const folder = document.createElement('span'); folder.className = 'folder'; folder.textContent = parts.join('/'); button.append(folder); }
      if (current?.path === name) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => { if (!busy && name !== current?.path && guard()) openDoc(name).catch(error => show(error.message,true)); });
      $('documents').append(button);
    }
    if (!docs.length) { const label = document.createElement('p'); label.className = 'muted small'; label.textContent = 'Create your first document.'; $('documents').append(label); }
  }
  async function refreshList() { docs = (await api('documents')).documents; renderList(); }
  function setDocument(doc) {
    current = doc; dirty = false; metaChanges = {}; editor.value = doc?.raw || '';
    $('current-title').textContent = doc?.path || 'Select a document';
    for (const input of metadataInputs) {
      const value = doc?.metadata?.[input.dataset.meta];
      if (input.tagName === 'SELECT' && value && ![...input.options].some(option => option.value === String(value))) {
        const option = new Option(String(value), String(value)); input.add(option);
      }
      if (input.type === 'checkbox') input.checked = value === true;
      else input.value = Array.isArray(value) ? value.join(', ') : value ?? '';
    }
    updateControls(); renderList(); schedulePreview();
    if (visualMode) refreshVisual();
    show(doc?.metadataError ? 'Invalid frontmatter: edit the YAML source and save to enable metadata controls.' : doc ? 'Editing ' + doc.path : 'Create or select a document.', !!doc?.metadataError);
  }
  async function openDoc(name) {
    busy = true; updateControls();
    try { setDocument(await api('document?path=' + encodeURIComponent(name))); }
    finally { busy = false; updateControls(); }
  }
  function markDirty() { if (current) { dirty = true; updateControls(); schedulePreview(); } }
  function schedulePreview() {
    clearTimeout(previewTimer);
    const id = ++generation;
    if (!current) { preview.srcdoc = '<p>Select a document to preview it.</p>'; return; }
    previewTimer = setTimeout(async () => {
      try {
        const data = await api('preview', 'POST', { path: current.path, raw: editor.value });
        if (id !== generation) return;
        const p = data.palette;
        const color = (key, fallback) => /^#[0-9a-f]{6}$/i.test(p?.[key]) ? p[key] : fallback;
        const css = 'body{font:16px/1.65 system-ui,sans-serif;margin:0;padding:24px;color:' + color('text_color','#203044') + ';background:' + color('background_color','#ffffff') + ';overflow-wrap:anywhere}h1{font-size:2em;line-height:1.15;letter-spacing:-.03em}h2,h3{line-height:1.3;margin-top:1.5em}a{color:' + color('link_color','#365fca') + '}pre,code{background:' + color('code_background','#edf1f8') + ';border-radius:5px}pre{padding:14px;overflow:auto}code{padding:2px 4px}pre code{padding:0}img{max-width:100%;height:auto}table{border-collapse:collapse;display:block;overflow:auto}th,td{border:1px solid ' + color('border_color','#dce1ea') + ';padding:8px}blockquote{border-left:3px solid ' + color('accent_color','#365fca') + ';padding-left:12px;margin-left:0}';
        preview.srcdoc = '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'"><style>' + css + '</style><article>' + data.html + '</article>';
      } catch (error) { if (id === generation) show('Preview: ' + error.message, true); }
    }, 250);
  }
  async function save() {
    if (!current || !dirty || busy) return;
    busy = true; updateControls();
    try {
      const body = { path: current.path, raw: editor.value, version: current.version };
      if (Object.keys(metaChanges).length) body.metadata = metaChanges;
      setDocument(await api('document', 'PUT', body)); show('Saved to disk.');
    } catch (error) { show(error.message, true); }
    finally { busy = false; updateControls(); }
  }
  function insert(text) {
    if (!current || busy) return;
    if (visualMode) { editor.value += (editor.value.endsWith('\n\n') ? '' : '\n\n') + text + '\n'; markDirty(); refreshVisual(); return; }
    const start = editor.selectionStart, end = editor.selectionEnd;
    editor.setRangeText(text, start, end, 'end'); editor.focus(); markDirty();
  }
  function setMode(visual) {
    visualMode = visual;
    $('visual-mode').setAttribute('aria-pressed',String(visual));
    $('markdown-mode').setAttribute('aria-pressed',String(!visual));
    editor.hidden = visual; $('visual-blocks').hidden = !visual;
    if (visual) refreshVisual();
    else { visualGeneration++; editor.focus(); }
  }
  async function refreshVisual() {
    const id = ++visualGeneration;
    const container = $('visual-blocks'); container.replaceChildren();
    if (!current) return;
    try {
      const raw = editor.value;
      const data = await api('blocks','POST',{raw});
      if (id !== visualGeneration || !visualMode || raw !== editor.value) return;
      visualPrefix = data.prefix; visualBlocks = data.blocks;
      // Do not enter visual mode unless its components reproduce the source exactly.
      if (visualPrefix + visualBlocks.map(block=>block.raw).join('') !== raw) throw new Error('Use Markdown mode for this document.');
      renderVisual();
    } catch (error) { if(id===visualGeneration) { setMode(false); show(error.message,true); } }
  }
  function syncVisual() {
    editor.value = visualPrefix + visualBlocks.map(block=>block.raw).join('');
    markDirty();
  }
  function renderVisual() {
    const container = $('visual-blocks'); container.replaceChildren();
    const names = {heading:'Heading',paragraph:'Text',bullet_list:'Bullet list',ordered_list:'Numbered list',fence:'Code',blockquote:'Quote',table:'Table',markdown:'Markdown'};
    const makeButton=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;};
    visualBlocks.forEach((block,index)=>{
      const card=document.createElement('section'); card.className='visual-card';card.dataset.kind=block.type;
      const head=document.createElement('div');head.className='visual-card-head';
      const label=document.createElement('strong');label.textContent=names[block.type]||'Markdown block';head.append(label);
      const actions=document.createElement('div');
      function move(delta) {
        const to=index+delta;if(to<0||to>=visualBlocks.length)return;
        [visualBlocks[index],visualBlocks[to]]=[visualBlocks[to],visualBlocks[index]];
        // An explicitly moved block needs a blank separator at its new position.
        visualBlocks.forEach((b,i)=>{if(i<visualBlocks.length-1&&!/\n[ \t]*\n$/.test(b.raw))b.raw=b.raw.replace(/\n?$/,'\n\n');});
        syncVisual();renderVisual();
      }
      actions.append(makeButton('↑',()=>move(-1)),makeButton('↓',()=>move(1)),makeButton('Remove',()=>{if(window.confirm('Remove this block?')){visualBlocks.splice(index,1);syncVisual();renderVisual();}}));head.append(actions);card.append(head);
      const area=document.createElement('textarea');area.setAttribute('aria-label',(names[block.type]||'Markdown')+' block '+(index+1));
      const heading = block.type==='heading' ? block.raw.match(/^( {0,3}#{1,6}[ \t]+)([^\r\n]*)([\s\S]*)$/) : null;
      if(heading){area.value=heading[2];area.rows=1;area.addEventListener('input',()=>{block.raw=heading[1]+area.value.replace(/[\r\n]+/g,' ')+heading[3];syncVisual();});}
      else {area.value=block.raw;area.rows=Math.max(2,Math.min(10,block.raw.split('\n').length));area.addEventListener('input',()=>{block.raw=area.value;syncVisual();});}
      card.append(area);container.append(card);
    });
    const add=document.createElement('div');add.className='visual-add';
    for (const [label,type,raw] of [['+ Heading','heading','## New heading\n\n'],['+ Text','paragraph','New paragraph\n\n'],['+ List','bullet_list','- Item\n\n'],['+ Code','fence','```\ncode\n```\n\n']]) {
      add.append(makeButton(label,()=>{const last=visualBlocks.at(-1);if(!last&&visualPrefix&&!visualPrefix.endsWith('\n'))visualPrefix+='\n\n';if(last&&!/\n[ \t]*\n$/.test(last.raw))last.raw=last.raw.replace(/\n?$/,'\n\n');visualBlocks.push({type,raw});syncVisual();renderVisual();}));
    }
    container.append(add);updateControls();
  }
  $('visual-mode').addEventListener('click',()=>setMode(true));
  $('markdown-mode').addEventListener('click',()=>setMode(false));
  function displayGit(state) {
    gitState=state;
    $('git-branch').textContent=state.available?'Current branch: '+state.branch:state.reason;
    $('git-files').replaceChildren();
    if(state.available)for(const change of state.changes){
      const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=change.path;
      label.append(input,document.createTextNode(change.status+' '+change.path));$('git-files').append(label);
    }
    $('git-commit').disabled=gitRunning||!state.available||!state.changes.length;
    $('git-push').disabled=gitRunning||!state.available||!state.origin;
    if(state.available&&!state.changes.length&&!gitRunning)$('git-status').textContent='No uncommitted managed files.';
  }
  async function refreshGit() {
    try {displayGit(await api('git'));}catch(error){$('git-status').textContent=error.message;}
  }
  $('git-button').addEventListener('click',async()=>{
    if(dirty||busy){show('Save the current document before Git publishing.',true);return;}
    $('git-status').textContent='';$('git-dialog').showModal();await refreshGit();
  });
  $('git-refresh').addEventListener('click',refreshGit);
  async function gitAction(action,body) {
    if(gitRunning)return;gitRunning=true;$('git-commit').disabled=true;$('git-push').disabled=true;
    $('git-status').textContent=action==='commit'?'Committing selected files…':'Pushing current branch…';
    try{const state=await api('git/'+action,'POST',body);$('git-status').textContent=action==='commit'?'Commit created.':'Branch pushed.';displayGit(state);}
    catch(error){$('git-status').textContent=error.message;}
    finally{gitRunning=false;if(gitState){$('git-commit').disabled=!gitState.available||!gitState.changes.length;$('git-push').disabled=!gitState.available||!gitState.origin;}}
  }
  $('git-commit').addEventListener('click',()=>{
    if(!gitState?.available)return;
    const files=[...$('git-files').querySelectorAll('input:checked')].map(input=>input.value);
    const message=$('git-message').value.trim();
    if(!files.length||!message){$('git-status').textContent='Select files and enter a commit message.';return;}
    if(window.confirm('Commit '+files.length+' selected file(s) on '+gitState.branch+'?'))gitAction('commit',{files,message,branch:gitState.branch});
  });
  $('git-push').addEventListener('click',()=>{
    if(gitState?.available&&window.confirm('Push all committed changes on '+gitState.branch+' to origin?'))gitAction('push',{branch:gitState.branch,confirmed:true});
  });
  function openPath(mode) {
    if (busy || (mode === 'new' && !guard())) return;
    if (mode === 'move' && dirty) { show('Save your changes before moving the document.',true); return; }
    pathMode = mode; $('path-heading').textContent = mode === 'new' ? 'New document' : 'Move or rename';
    $('path-submit').textContent = mode === 'new' ? 'Create' : 'Move';
    $('document-path').value = mode === 'new' ? '' : current.path;
    $('path-dialog').showModal(); $('document-path').focus();
  }
  $('filter').addEventListener('input', renderList);
  editor.addEventListener('input', markDirty);
  metadataInputs.forEach(input => input.addEventListener('input', () => { metaChanges[input.dataset.meta] = input.type === 'checkbox' ? input.checked : input.value; markDirty(); }));
  $('save-button').addEventListener('click', save);
  $('new-button').addEventListener('click', () => openPath('new'));
  $('move-button').addEventListener('click', () => openPath('move'));
  $('path-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true; updateControls();
    try {
      const path = $('document-path').value.trim();
      const doc = pathMode === 'new'
        ? await api('document','POST',{path,raw:'# New document\n'})
        : await api('document/move','POST',{path:current.path,destination:path,version:current.version});
      $('path-dialog').close(); await refreshList(); setDocument(doc);
    } catch (error) { show(error.message,true); $('path-dialog').close(); }
    finally { busy = false; updateControls(); }
  });
  $('delete-button').addEventListener('click', async () => {
    if (busy || !current || !window.confirm('Delete ' + current.path + ' from disk?')) return;
    busy = true; updateControls();
    try {
      await api('document','DELETE',{path:current.path,version:current.version});
      await refreshList(); setDocument(null);
      if (docs[0]) setDocument(await api('document?path=' + encodeURIComponent(docs[0])));
      show('Document deleted.');
    } catch(error) { show(error.message,true); }
    finally { busy = false; updateControls(); }
  });
  document.querySelectorAll('[data-insert]').forEach(button => button.addEventListener('click', () => insert(button.dataset.insert)));
  $('image-button').addEventListener('click', () => { if (current) $('image-file').click(); });
  $('image-file').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file || !current) return;
    const target = current.path;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Image exceeds 5 MB');
      const data = await new Promise((resolve,reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file);
      });
      const result = await api('image','POST',{name:file.name,data});
      if (current?.path === target) insert('![' + file.name.replace(/[\[\]\\]/g,'') + '](' + result.url + ')');
      show('Image uploaded to public/images.');
    } catch (error) { show(error.message,true); }
    finally { event.target.value = ''; }
  });
  $('settings-button').addEventListener('click', async () => {
    try {
      settings = await api('settings');
      $('site-name').value = settings.site_name; $('author').value = settings.author; $('description').value = settings.description;
      $('preset').replaceChildren(...settings.palettes.map(value => new Option(value,value)));
      $('preset').value = settings.preset; $('mode').value = settings.mode;
      document.querySelectorAll('[data-section]').forEach(input => input.checked = !!settings.sections[input.dataset.section]);
      $('settings-dialog').showModal();
    } catch (error) { show(error.message,true); }
  });
  $('settings-form').addEventListener('submit', async event => {
    event.preventDefault();
    try {
      settings = await api('settings','PUT',{ version:settings.version, site_name:$('site-name').value,
        author:$('author').value, description:$('description').value, preset:$('preset').value, mode:$('mode').value,
        sections:Object.fromEntries([...document.querySelectorAll('[data-section]')].map(input => [input.dataset.section,input.checked])) });
      $('settings-dialog').close(); show('Settings saved to config/config.yaml.'); schedulePreview();
    } catch(error) { show(error.message,true); $('settings-dialog').close(); }
  });
  function openBuild(mode) {
    if (dirty || busy) { show('Save your changes before checking or exporting.',true); return; }
    buildMode = mode;
    $('build-heading').textContent = mode === 'check' ? 'Check documentation' : 'Export documentation';
    $('build-mode-label').hidden = mode === 'check'; $('run-build').textContent = mode === 'check' ? 'Run check' : 'Export';
    $('build-output').hidden = true; $('build-output').textContent = '';
    $('build-dialog').showModal();
  }
  $('check-button').addEventListener('click', () => openBuild('check'));
  $('build-button').addEventListener('click', () => openBuild('static'));
  $('build-form').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('run-build').disabled) return;
    $('run-build').disabled = true; $('build-output').hidden = false; $('build-output').textContent = 'Running…';
    try {
      const data = await api('build','POST',{mode:buildMode === 'check' ? 'check' : $('build-mode').value});
      $('build-output').textContent = data.output; show('Operation completed.');
    } catch(error) { $('build-output').textContent = error.message; show('Operation failed.',true); }
    finally { $('run-build').disabled = false; }
  });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
  window.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); } });
  window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  async function initialize() {
    if (!token) throw new Error('Open the session URL printed by ncmds studio.');
    await refreshList(); if (docs[0]) await openDoc(docs[0]); else setDocument(null);
  }
  initialize().catch(error => { show(error.message,true); document.querySelectorAll('button').forEach(button => button.disabled = true); });
})();
