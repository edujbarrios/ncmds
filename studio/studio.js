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
  let copyPlan = null, copying = false;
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
    $('collection-copy-button').disabled = busy;
    $('media-button').disabled = busy;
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
    const frontmatter=editor.value.match(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m);
    const bodyStart=frontmatter?.index===0?frontmatter[0].length:0;
    const start=Math.max(bodyStart,editor.selectionStart),end=Math.max(bodyStart,editor.selectionEnd);
    if(bodyStart&&start===bodyStart&&!editor.value.slice(0,bodyStart).endsWith('\n'))text='\n'+text;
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
  const mediaDialog=$('media-dialog');
  let mediaImages=[],mediaSelected=null,mediaCallback=null,mediaSharedOnly=false,mediaLoading=false,mediaGeneration=0,mediaTruncated=false;
  function mediaStatus(message,error=false){$('media-status').textContent=message;$('media-status').classList.toggle('error',error);}
  function mediaControls(){
    $('media-upload').disabled=mediaLoading;
    $('media-use').disabled=mediaLoading||!mediaSelected||!mediaCallback;
    mediaDialog.querySelectorAll('[data-close]').forEach(button=>button.disabled=mediaLoading);
  }
  function renderMediaList(){
    const filter=$('media-search').value.toLowerCase();
    const images=mediaImages.filter(item=>(!mediaSharedOnly||item.scope==='public')&&item.path.toLowerCase().includes(filter));
    $('media-count').textContent=images.length+' image'+(images.length===1?'':'s')+(mediaTruncated?' · library limit reached':'');
    const list=$('media-list');list.replaceChildren();
    for(const item of images){
      const button=document.createElement('button');button.type='button';button.className='media-item';
      button.dataset.url=item.url;button.setAttribute('aria-pressed',String(mediaSelected?.url===item.url));
      const title=document.createElement('strong');title.textContent=item.path;
      const scope=document.createElement('span');scope.className='muted small';scope.textContent=item.scope==='public'?'Shared image':'Document image';
      button.append(title,scope);button.addEventListener('click',()=>{if(!mediaLoading)selectMedia(item,true);});list.append(button);
    }
    if(!images.length){const empty=document.createElement('p');empty.className='muted small';empty.textContent='No matching images.';list.append(empty);}
  }
  async function selectMedia(item,focus=false){
    mediaSelected=item;const id=++mediaGeneration;renderMediaList();mediaControls();
    if(focus)[...$('media-list').querySelectorAll('button')].find(button=>button.dataset.url===item?.url)?.focus();
    const image=$('media-preview'),note=$('media-preview-note');
    image.hidden=true;image.removeAttribute('src');note.hidden=false;note.textContent=item?'Loading preview…':'Select an image to preview it.';
    $('media-name').textContent=item?.path||'';$('media-size').textContent=item?Math.ceil(item.bytes/1024)+' KB':'';
    $('media-url').value=item?.url||'';$('media-alt').value='';
    if(!item)return;
    try{
      const data=await api('images/preview?scope='+encodeURIComponent(item.scope)+'&path='+encodeURIComponent(item.path));
      if(id!==mediaGeneration||!mediaDialog.open)return;
      image.src=data.data;image.hidden=false;note.hidden=true;
    }catch(error){if(id===mediaGeneration)note.textContent=error.message;}
  }
  $('media-preview').addEventListener('error',()=>{
    $('media-preview').hidden=true;$('media-preview-note').hidden=false;$('media-preview-note').textContent='The browser could not decode this image.';
  });
  async function refreshMedia(selectedUrl){
    const data=await api('images');mediaImages=data.images;mediaTruncated=data.truncated;
    await selectMedia(mediaImages.find(item=>item.url===selectedUrl&&(!mediaSharedOnly||item.scope==='public'))||null);
  }
  async function openMedia(callback,sharedOnly=false,pickOnly=false){
    if(mediaLoading||mediaDialog.open)return;
    mediaCallback=callback;mediaSharedOnly=sharedOnly;mediaLoading=true;mediaImages=[];mediaSelected=null;mediaTruncated=false;
    $('media-search').value='';$('media-alt-label').hidden=!callback||sharedOnly||pickOnly;$('media-alt-hint').hidden=!callback||sharedOnly||pickOnly;
    $('media-use').hidden=!callback;$('media-use').textContent=sharedOnly||pickOnly?'Use image':'Insert image';
    mediaStatus('Loading images…');selectMedia(null);mediaControls();mediaDialog.showModal();
    try{await refreshMedia();mediaStatus('');}catch(error){mediaStatus(error.message,true);}
    finally{mediaLoading=false;mediaControls();}
  }
  $('media-search').addEventListener('input',renderMediaList);
  $('media-dialog').addEventListener('cancel',event=>{if(mediaLoading)event.preventDefault();});
  $('media-dialog').addEventListener('close',()=>{mediaGeneration++;mediaCallback=null;$('media-preview').removeAttribute('src');});
  $('media-upload').addEventListener('click',()=>$('image-file').click());
  $('image-file').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file||mediaLoading)return;
    mediaLoading=true;mediaControls();mediaStatus('Uploading…');
    try{
      if(file.size>5*1024*1024)throw new Error('Image exceeds 5 MB');
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Could not read the image'));reader.readAsDataURL(file);});
      const result=await api('image','POST',{name:file.name,data});
      $('media-search').value='';await refreshMedia(result.url);mediaStatus('Image uploaded to public/images.');
    }catch(error){mediaStatus(error.message,true);}
    finally{mediaLoading=false;mediaControls();event.target.value='';}
  });
  $('media-use').addEventListener('click',()=>{
    if(!mediaSelected||!mediaCallback||mediaLoading)return;
    const callback=mediaCallback,item=mediaSelected,alt=$('media-alt').value;
    mediaDialog.close();callback(item,alt);
  });
  $('media-button').addEventListener('click',()=>openMedia(null));
  $('image-button').addEventListener('click',()=>{
    if(!current||busy)return;
    const target=current.path;
    openMedia((item,alt)=>{
      if(current?.path!==target||busy)return;
      const escaped=alt.replace(/([\\\[\]])/g,'\\$1').replace(/[\r\n]+/g,' ');
      insert('!['+escaped+']('+item.url+')');show('Image inserted. Save the document to keep changes.');
    });
  });
  // Schema-driven controls are shared across settings categories. Keep edits in
  // memory until Save; the API only receives fields whose values actually changed.
  const settingIds = {site_name:'site-name',author:'author',description:'description','theme.preset':'preset','theme.default':'mode'};
  let settingDraft = {}, settingGroup = 'general', savingSettings = false, indexingSettings = false;
  function settingsChanges() {
    return Object.fromEntries(Object.entries(settingDraft).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(settings.values[key])));
  }
  function settingStatus(message='',error=false) {
    $('settings-status').textContent=message;
    $('settings-status').classList.toggle('error',error);
  }
  function updateSetting(key,value) {
    settingDraft[key]=value;
    const count=Object.keys(settingsChanges()).length;
    settingStatus(count?count+' unsaved '+(count===1?'change':'changes'):'No unsaved changes');
    $('settings-save').disabled=savingSettings||indexingSettings||!count;
    updatePalettePreview();updateIndexControls();
  }
  function previewPalette(mode) {
    const base=settings.themePalettes[settingDraft['theme.preset']]?.[mode]||settings.themePalettes.navy[mode];
    return Object.fromEntries(Object.entries(base).map(([key,color])=>{
      const override=settingDraft['theme.'+mode+'.'+key];
      return [key,typeof override==='string'&&/^#[0-9a-f]{6}$/i.test(override)?override:color];
    }));
  }
  function updatePalettePreview() {
    if(!settings)return;
    for(const mode of ['dark','light']){
      const palette=previewPalette(mode);
      const preview=$('settings-preview-'+mode);
      if(preview)for(const [key,value] of Object.entries(palette))preview.style.setProperty('--preview-'+key.replaceAll('_','-'),value);
      document.querySelectorAll('[data-color-mode="'+mode+'"]').forEach(input=>{
        const color=palette[input.dataset.colorKey];
        if(input.value!==color)input.value=color;
        const caption=input.parentElement.querySelector('.color-value');if(caption)caption.textContent=color;
      });
    }
  }
  function fieldId(key) {return settingIds[key]||'setting-'+key.replaceAll('.','-');}
  function makeField(field) {
    if(field.type==='collections')return makeCollections(field);
    if(field.type==='rows')return makeRows(field);
    if(field.type==='optional-number')return makeOptionalNumber(field);
    const wrapper=document.createElement('label');
    wrapper.className='setting-field'+(field.type==='boolean'?' setting-toggle':'');
    const id=fieldId(field.key), name=document.createElement('span');
    name.textContent=field.label;
    const input=['textarea','list'].includes(field.type)?document.createElement('textarea'):['select','credential'].includes(field.type)?document.createElement('select'):document.createElement('input');
    input.id=id;
    input.dataset.setting=field.key;
    if(field.type==='select'||field.type==='credential'){
      input.replaceChildren(...field.options.map(option=>new Option(option.label,option.value)));
      // An advanced or environment-driven current value can be preserved without
      // coercing it to the first option when the user edits another field.
      if(!field.options.some(option=>option.value===settingDraft[field.key]))input.append(new Option('Current configuration',settingDraft[field.key]));
    } else if(field.type==='textarea'||field.type==='list'){input.rows=3;input.maxLength=field.maxLength;if(field.type==='list')input.placeholder='model-one\nmodel-two';}
    else if(field.type==='boolean')input.type='checkbox';
    else if(field.type==='number'){input.type='number';input.min=field.min;input.max=field.max;input.step=field.step;}
    else {input.type='text';if(field.maxLength)input.maxLength=field.maxLength;}
    if(field.key.startsWith('sections.'))input.dataset.section=field.key.slice(9);
    wrapper.htmlFor=id;
    if(field.type==='boolean'){input.checked=settingDraft[field.key]===true;wrapper.append(input,name);}
    else {input.value=settingDraft[field.key]??'';wrapper.append(name,input);}
    input.addEventListener('input',()=>{
      const value=field.type==='boolean'?input.checked:field.type==='number'?(input.value===''?null:Number(input.value)):input.value;
      updateSetting(field.key,value);
    });
    if(field.type==='credential'){
      const current=settings.credentialStatuses[field.key];const hint=document.createElement('small');hint.className='muted';
      hint.textContent='YAML: '+current.yaml+'. Environment variable: '+(current.environmentPresent?'present in this Studio process.':'not present in this Studio process.');
      wrapper.append(hint);
    }
    if(field.type==='endpoint'&&settings.hiddenEndpoints?.includes(field.key)){
      input.placeholder='Existing endpoint hidden; enter a replacement';
      const hint=document.createElement('small');hint.className='muted';hint.textContent='An advanced or credential-bearing URL is preserved until you enter a replacement.';wrapper.append(hint);
    }
    if(field.hint){const hint=document.createElement('small');hint.className='muted';hint.textContent=field.hint;wrapper.append(hint);}
    if(field.type==='asset'){
      input.placeholder='/static/images/logo.png';
      const box=document.createElement('div');box.className='setting-asset';box.append(wrapper);
      const picker=document.createElement('button');picker.type='button';picker.className='button secondary';picker.textContent='Choose image';
      picker.setAttribute('aria-label','Choose '+field.label.toLowerCase());
      picker.addEventListener('click',()=>openMedia(item=>{
        input.value=item.url;updateSetting(field.key,item.url);settingStatus('Image selected. Save settings to use it.');
      },true));
      box.append(picker);return box;
    }
    return wrapper;
  }
  function makeOptionalNumber(field){
    const wrapper=document.createElement('div');wrapper.className='setting-optional';
    const label=document.createElement('label');label.textContent=field.label;
    const input=document.createElement('input');input.type='number';input.id=fieldId(field.key);input.dataset.setting=field.key;
    input.min=field.min;input.max=field.max;input.step=field.step;
    input.value=settingDraft[field.key]??field.fallback;
    const omit=document.createElement('label');omit.className='setting-toggle';
    const check=document.createElement('input');check.type='checkbox';check.id=input.id+'-omit';check.checked=settingDraft[field.key]===null;
    input.disabled=check.checked;omit.append(check,document.createTextNode('Omit parameter'));
    input.addEventListener('input',()=>updateSetting(field.key,input.value===''?null:Number(input.value)));
    check.addEventListener('change',()=>{input.disabled=check.checked;updateSetting(field.key,check.checked?null:Number(input.value||field.fallback));});
    label.append(input);wrapper.append(label,omit);
    if(field.hint){const hint=document.createElement('small');hint.className='muted';hint.textContent=field.hint;wrapper.append(hint);}
    return wrapper;
  }
  function updateIndexControls(){
    const button=$('semantic-index-button');
    if(button)button.disabled=indexingSettings||savingSettings||!settingDraft['ai_chat.embeddings.enabled']||Object.keys(settingsChanges()).length>0;
  }
  function makeSemanticIndexPanel(){
    const panel=document.createElement('section');panel.className='semantic-index-panel';
    const heading=document.createElement('h4');heading.textContent='Semantic index';
    const description=document.createElement('p');description.className='muted small';description.textContent='Save settings first. Generate the index from published documentation and regenerate it after content or model changes. This sends public passages to the configured provider and may incur charges.';
    const current=document.createElement('p');current.className='small';current.id='semantic-index-status';
    current.setAttribute('role','status');current.textContent=settings.semanticIndexPresent?'An index file exists. It may need regeneration after changes.':'No index file exists yet.';
    const button=document.createElement('button');button.type='button';button.id='semantic-index-button';button.className='button secondary';button.textContent='Generate semantic index';
    const output=document.createElement('pre');output.className='semantic-index-output';output.hidden=true;
    button.addEventListener('click',async()=>{
      if(dirty){settingStatus('Save the current document before generating an index.',true);return;}
      if(button.disabled||!window.confirm('Send public documentation passages to your configured embedding provider to generate an index? Provider charges may apply.'))return;
      indexingSettings=true;updateIndexControls();$('settings-save').disabled=true;$('settings-content').inert=true;$('settings-nav').inert=true;
      current.textContent='Generating index…';settingStatus('Index generation in progress.');output.hidden=true;
      try{
        const result=await api('build','POST',{mode:'index',confirmed:true});
        settings.semanticIndexPresent=true;current.textContent='Index generated. Commit config/semantic-index.json to deploy it.';output.textContent=result.output;output.hidden=false;settingStatus('Semantic index generated.');
      }catch(error){current.textContent='Index generation failed. Review provider configuration and credentials.';output.textContent=error.message;output.hidden=false;settingStatus('Index generation failed.',true);}
      finally{indexingSettings=false;$('settings-content').inert=false;$('settings-nav').inert=false;updateIndexControls();$('settings-save').disabled=!Object.keys(settingsChanges()).length;}
    });
    panel.append(heading,description,current,button,output);return panel;
  }
  function makeRows(field){
    const wrapper=document.createElement('section');wrapper.className='structured-list';wrapper.dataset.listKey=field.key;
    const heading=document.createElement('h4');heading.textContent=field.label;wrapper.append(heading);
    const schema=settings.listSchemas[field.key];
    const hint=document.createElement('p');hint.className='muted small';hint.textContent='Add, edit and reorder entries. Existing document files are not changed.';wrapper.append(hint);
    const destinations=document.createElement('datalist');destinations.id='destinations-'+fieldId(field.key);
    destinations.replaceChildren(...['/','/docs','/insights',...docs.map(path=>'/docs/'+path.slice(0,-3).split('/').map(encodeURIComponent).join('/'))].map(url=>new Option(url,url)));wrapper.append(destinations);
    function newRow(s){return {originalIndex:null,values:Object.fromEntries(s.fields.map(c=>[c.key,c.initial??(c.type==='boolean'?false:'')])),...(s.children?{children:[]}:{})};}
    function editor(s,read,write){
      const container=document.createElement('div');container.className='structured-entries';
      const entries=document.createElement('div');entries.className='structured-rows';
      const add=document.createElement('button');add.type='button';add.className='button secondary';add.textContent='+ Add '+s.itemLabel.toLowerCase();add.dataset.rowAdd=s.itemLabel;
      function render(){
        entries.replaceChildren();
        const rows=read();
        for(const [index,row] of rows.entries()){
          const card=document.createElement('section');card.className='structured-row';card.dataset.rowIndex=String(index);
          const bar=document.createElement('div');bar.className='structured-row-heading';
          const title=document.createElement('strong');title.textContent=s.itemLabel+' '+(index+1);bar.append(title);
          const controls=document.createElement('div');controls.className='structured-row-controls';
          for(const [text,delta] of [['Move up',-1],['Move down',1]]){
            const button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent=delta<0?'↑':'↓';button.setAttribute('aria-label',text+' '+s.itemLabel.toLowerCase()+' '+(index+1));button.disabled=index+delta<0||index+delta>=rows.length;
            button.addEventListener('click',()=>{const next=read().slice();[next[index],next[index+delta]]=[next[index+delta],next[index]];write(next);render();});controls.append(button);
          }
          const remove=document.createElement('button');remove.type='button';remove.className='button danger';remove.textContent='Remove';
          remove.setAttribute('aria-label','Remove '+s.itemLabel.toLowerCase()+' '+(index+1));
          remove.addEventListener('click',()=>{write(read().filter((_,i)=>i!==index));render();});controls.append(remove);bar.append(controls);card.append(bar);
          const grid=document.createElement('div');grid.className='form-grid';
          for(const cell of s.fields){
            const label=document.createElement('label');label.textContent=cell.label;
            const input=cell.type==='select'?document.createElement('select'):cell.type==='textarea'?document.createElement('textarea'):document.createElement('input');
            input.dataset.rowField=cell.key;
            if(cell.type==='select'){
              for(const option of cell.options)input.append(new Option(option||'None',option));
              if(!cell.options.includes(row.values[cell.key]))input.append(new Option('Current configuration',row.values[cell.key]));
            }else if(cell.type==='boolean'){input.type='checkbox';input.checked=row.values[cell.key]===true;}
            else if(cell.type==='textarea'){input.rows=2;input.maxLength=cell.max;}
            else{input.type='text';input.maxLength=cell.max;if(cell.type==='url')input.setAttribute('list',destinations.id);}
            if(cell.type!=='boolean')input.value=row.values[cell.key]??'';
            input.addEventListener('input',()=>{
              const next=read().slice(),old=next[index];
              next[index]={...old,values:{...old.values,[cell.key]:cell.type==='boolean'?input.checked:input.value}};write(next);
            });
            label.append(input);grid.append(label);
          }
          card.append(grid);
          if(s.children){
            const child=document.createElement('div');child.className='structured-nested';
            child.append(editor(s.children.schema,()=>read()[index].children||[],next=>{
              const rows=read().slice();rows[index]={...rows[index],children:next};write(rows);
            }));card.append(child);
          }
          entries.append(card);
        }
        if(!rows.length){const empty=document.createElement('p');empty.className='muted small';empty.textContent='No '+s.label.toLowerCase()+' configured.';entries.append(empty);}
        add.disabled=rows.length>=50;
      }
      add.addEventListener('click',()=>{write([...read(),newRow(s)]);render();});
      container.append(entries,add);render();return container;
    }
    wrapper.append(editor(schema,()=>settingDraft[field.key],value=>updateSetting(field.key,value)));
    return wrapper;
  }
  function makeCollections(field){
    const container=document.createElement('div');container.className='setting-collections';
    const folders=[...new Set(docs.flatMap(doc=>{const parts=doc.split('/');return parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));}))].sort();
    const suggestions=document.createElement('datalist');suggestions.id='collection-folders';
    suggestions.replaceChildren(...folders.map(folder=>new Option(folder,folder)));
    const enableLabel=document.createElement('label');enableLabel.className='setting-toggle';
    const enabled=document.createElement('input');enabled.type='checkbox';enabled.id='collections-enabled';enabled.checked=settingDraft[field.key].enabled;
    enableLabel.append(enabled,document.createTextNode('Enable version and language collections'));
    const note=document.createElement('p');note.className='muted small';note.textContent='Collections point to existing folders within docs/. Adding, editing or removing them never moves, deletes or translates Markdown files.';
    const content=document.createElement('div');content.className='collection-content';
    const defaultLabel=document.createElement('label');defaultLabel.textContent='Default collection';
    const defaultSelect=document.createElement('select');defaultSelect.id='collection-default';defaultLabel.append(defaultSelect);
    const list=document.createElement('div');list.className='collection-list';
    const add=document.createElement('button');add.type='button';add.className='button secondary';add.id='collection-add';add.textContent='+ Add collection';
    content.append(defaultLabel,list,add);container.append(enableLabel,note,suggestions,content);
    const state=()=>settingDraft[field.key];
    function write(value){updateSetting(field.key,value);}
    function refreshDefault(){
      const options=state().rows.map((row,index)=>new Option(row.label||row.id||'Collection '+(index+1),row.id));
      defaultSelect.replaceChildren(...options);defaultSelect.value=state().defaultId;
    }
    function appendRow(){
      const before=state();
      let n=before.rows.length+1,id='collection-'+n;
      while(before.rows.some(row=>row.id===id))id='collection-'+(++n);
      const row={originalIndex:null,id,version:'',language:'en',path:'',label:'',ui_text:{}};
      write({...before,rows:[...before.rows,row],defaultId:before.defaultId||id});renderRows();
    }
    function changeRow(index,key,value,textOverride=false){
      const before=state(),old=before.rows[index];
      const row=textOverride?{...old,ui_text:{...old.ui_text,[key]:value}}:{...old,[key]:value};
      if(textOverride&&!value)delete row.ui_text[key];
      const rows=before.rows.map((item,i)=>i===index?row:item);
      const defaultId=!textOverride&&key==='id'&&before.defaultId===old.id?value:before.defaultId;
      write({...before,rows,defaultId});
      if(key==='id'||key==='label')refreshDefault();
    }
    function renderRows(){
      list.replaceChildren();content.hidden=!state().enabled;
      for(const [index,row] of state().rows.entries()){
        const card=document.createElement('section');card.className='collection-card';card.dataset.collectionIndex=String(index);
        const head=document.createElement('div');head.className='collection-card-heading';
        const title=document.createElement('strong');title.textContent='Collection '+(index+1);
        const remove=document.createElement('button');remove.type='button';remove.className='button danger';remove.textContent='Remove';
        remove.setAttribute('aria-label','Remove collection '+(index+1));
        remove.addEventListener('click',()=>{
          const before=state(),rows=before.rows.filter((_,i)=>i!==index);
          write({...before,rows,defaultId:before.defaultId===before.rows[index].id?(rows[0]?.id||''):before.defaultId});renderRows();
        });
        head.append(title,remove);const grid=document.createElement('div');grid.className='form-grid';
        const rowFields=[['id','Identifier','v2-es',60],['version','Version','2.0',80],['language','Language tag','es',64],['path','Document folder','v2/es',300],['label','Display label (optional)','Version 2 · Español',120]];
        for(const [key,label,placeholder,maxLength] of rowFields){
          const fieldLabel=document.createElement('label');fieldLabel.textContent=label;
          const input=document.createElement('input');input.type='text';input.dataset.collectionField=key;input.value=row[key];input.placeholder=placeholder;input.maxLength=maxLength;
          if(key==='path')input.setAttribute('list','collection-folders');
          input.addEventListener('input',()=>changeRow(index,key,input.value));fieldLabel.append(input);grid.append(fieldLabel);
        }
        const details=document.createElement('details');details.className='collection-text';const summary=document.createElement('summary');summary.textContent='Override translated interface labels';
        const texts=document.createElement('div');texts.className='form-grid';
        for(const [key,label] of Object.entries(settings.collectionTextLabels)){
          const fieldLabel=document.createElement('label');fieldLabel.textContent=label;
          const input=document.createElement('input');input.type='text';input.dataset.collectionText=key;input.value=row.ui_text[key]||'';input.placeholder='Use site default';input.maxLength=500;
          input.addEventListener('input',()=>changeRow(index,key,input.value,true));fieldLabel.append(input);texts.append(fieldLabel);
        }
        details.append(summary,texts);card.append(head,grid,details);list.append(card);
      }
      refreshDefault();add.disabled=state().rows.length>=100;
    }
    enabled.addEventListener('change',()=>{
      if(!enabled.checked&&state().rows.length&&!window.confirm('Disable collection configuration? Markdown files are not changed.')){enabled.checked=true;return;}
      write({...state(),enabled:enabled.checked});
      if(enabled.checked&&!state().rows.length)appendRow();else renderRows();
    });
    defaultSelect.addEventListener('input',()=>write({...state(),defaultId:defaultSelect.value}));
    add.addEventListener('click',appendRow);renderRows();return container;
  }
  function makeColor(field,mode) {
    const row=document.createElement('div');row.className='setting-color';
    const name=document.createElement('label');name.htmlFor=fieldId(field.key);name.textContent=field.label;
    const control=document.createElement('div');control.className='color-control';
    const input=document.createElement('input');input.type='color';input.id=fieldId(field.key);input.dataset.colorMode=mode;input.dataset.colorKey=field.key.split('.').at(-1);
    const value=document.createElement('span');value.className='color-value';
    const override=document.createElement('label');override.className='color-override';
    const check=document.createElement('input');check.type='checkbox';check.checked=settingDraft[field.key]!==null;
    check.setAttribute('aria-label','Override '+mode+' '+field.label.toLowerCase());override.append(check,document.createTextNode('Custom'));
    input.disabled=!check.checked;
    check.addEventListener('change',()=>{input.disabled=!check.checked;updateSetting(field.key,check.checked?input.value:null);});
    input.addEventListener('input',()=>updateSetting(field.key,input.value));
    control.append(input,value,override);row.append(name,control);return row;
  }
  function makePreview(mode) {
    const container=document.createElement('div');container.className='palette-preview';container.id='settings-preview-'+mode;
    const label=document.createElement('span');label.className='palette-label';label.textContent=mode==='light'?'Light preview':'Dark preview';
    const sample=document.createElement('div');sample.className='palette-sample';
    const title=document.createElement('strong');title.textContent='Getting started';
    const description=document.createElement('p');description.textContent='Everything you need to use your documentation.';
    const indicators=document.createElement('div');indicators.className='palette-sample-actions';
    const button=document.createElement('span');button.className='palette-sample-button';button.textContent='Read docs';
    const link=document.createElement('span');link.className='palette-sample-link';link.textContent='Learn more';
    const code=document.createElement('code');code.textContent='ncmds dev';
    indicators.append(button,link);sample.append(title,description,indicators,code);container.append(label,sample);return container;
  }
  function renderSettingGroup(id) {
    settingGroup=id;
    const group=settings.groups.find(item=>item.id===id)||settings.groups[0];
    const content=$('settings-content');content.replaceChildren();content.scrollTop=0;
    document.querySelectorAll('#settings-nav button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.group===group.id)));
    const heading=document.createElement('h3');heading.textContent=group.label;content.append(heading);
    const fields=document.createElement('div');fields.className='settings-fields';
    for(const field of group.fields.filter(field=>field.type!=='color'))fields.append(makeField(field));
    content.append(fields);
    if(group.id==='semantic')content.append(makeSemanticIndexPanel());
    if(group.id==='appearance'){
      const previews=document.createElement('div');previews.className='palette-previews';previews.append(makePreview('dark'),makePreview('light'));content.append(previews);
      for(const mode of ['dark','light']){
        const details=document.createElement('details');details.className='palette-details';
        const summary=document.createElement('summary');summary.textContent=(mode==='dark'?'Dark':'Light')+' color overrides';
        const grid=document.createElement('div');grid.className='palette-colors';
        for(const field of group.fields.filter(field=>field.type==='color'&&field.key.startsWith('theme.'+mode+'.')))grid.append(makeColor(field,mode));
        details.append(summary,grid);content.append(details);
      }
    }
    if(group.id==='branding'||group.id==='homepage'){
      const hint=document.createElement('p');hint.className='muted small';hint.textContent='Uploaded files are saved immediately in public/images. Save settings to use them on the website.';content.append(hint);
    }
    updatePalettePreview();updateIndexControls();
  }
  function renderSettings() {
    settingDraft={...settings.values};settingGroup='general';
    const nav=$('settings-nav');nav.replaceChildren();
    for(const group of settings.groups){
      const button=document.createElement('button');button.type='button';button.dataset.group=group.id;button.textContent=group.label;
      button.addEventListener('click',()=>renderSettingGroup(group.id));nav.append(button);
    }
    renderSettingGroup(settingGroup);settingStatus('No unsaved changes');$('settings-save').disabled=true;
  }
  $('settings-button').addEventListener('click', async () => {
    try {settings=await api('settings');renderSettings();$('settings-dialog').showModal();}
    catch(error){show(error.message,true);}
  });
  $('settings-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(savingSettings||indexingSettings||!settings)return;
    const changes=settingsChanges();if(!Object.keys(changes).length)return;
    savingSettings=true;$('settings-save').disabled=true;$('settings-content').inert=true;$('settings-nav').inert=true;settingStatus('Saving…');
    try {
      settings=await api('settings','PUT',{version:settings.version,changes});
      settingDraft={...settings.values};$('settings-dialog').close();show('Settings saved to config/config.yaml.');schedulePreview();
    }catch(error){settingStatus(error.message,true);}
    finally{savingSettings=false;$('settings-content').inert=false;$('settings-nav').inert=false;$('settings-save').disabled=!Object.keys(settingsChanges()).length;}
  });
  const copyDialog=$('collection-copy-dialog'), copySource=$('copy-source'), copyTarget=$('copy-target');
  function copySelection(){return {sourceId:copySource.value,targetId:copyTarget.value};}
  function copyStatus(message,error=false){$('copy-status').textContent=message;$('copy-status').classList.toggle('error',error);}
  function copyControls(){
    copySource.disabled=copying;copyTarget.disabled=copying;
    $('copy-preview').disabled=copying||!copySource.value||!copyTarget.value||copySource.value===copyTarget.value;
    $('copy-confirm').disabled=copying||!copyPlan?.create.length;
    copyDialog.querySelectorAll('[data-close]').forEach(button=>button.disabled=copying);
  }
  function resetCopy(){
    copyPlan=null;$('copy-results').hidden=true;$('copy-results').replaceChildren();copyStatus('');copyControls();
  }
  copySource.addEventListener('change',resetCopy);copyTarget.addEventListener('change',resetCopy);
  copyDialog.addEventListener('cancel',event=>{if(copying)event.preventDefault();});
  $('collection-copy-button').addEventListener('click',async()=>{
    if(dirty||busy){show('Save the current document before copying collections.',true);return;}
    if(copying)return;
    copying=true;
    try{
      const data=await api('collection-copy');
      for(const select of [copySource,copyTarget]){
        select.replaceChildren(new Option('Choose a collection',''));
        for(const c of data.collections)select.add(new Option(c.label+' ('+c.path+')',c.id));
      }
      copySource.value=data.collections[0]?.id||'';copyTarget.value=data.collections[1]?.id||'';
      resetCopy();
      if(data.collections.length<2)copyStatus('Configure at least two collections in Site settings → Languages & versions.');
      copyDialog.showModal();
    }catch(error){show(error.message,true);}
    finally{copying=false;copyControls();}
  });
  $('collection-copy-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if($('copy-preview').disabled)return;
    resetCopy();copying=true;copyControls();copyStatus('Comparing…');
    try{
      copyPlan=await api('collection-copy/preview','POST',copySelection());
      const results=$('copy-results');
      for(const [heading,items] of [
        ['Missing pages ('+copyPlan.create.length+')',copyPlan.create],
        ['Existing counterparts ('+copyPlan.existing.length+')',copyPlan.existing.map(item=>item.path+' — '+item.status)]
      ]){
        const title=document.createElement('h3');title.textContent=heading;results.append(title);
        if(!items.length){const empty=document.createElement('p');empty.textContent='None';results.append(empty);continue;}
        const list=document.createElement('ul');
        for(const item of items){const li=document.createElement('li');li.textContent=item;list.append(li);}
        results.append(list);
      }
      results.hidden=false;
      copyStatus(copyPlan.create.length+' missing · '+copyPlan.existing.filter(item=>item.status==='published').length+' published · '+copyPlan.existing.filter(item=>item.status==='draft').length+' drafts in target');
    }catch(error){copyStatus(error.message,true);}
    finally{copying=false;copyControls();}
  });
  $('copy-confirm').addEventListener('click',async()=>{
    if(copying||!copyPlan?.create.length)return;
    if(dirty||busy){copyStatus('Save the current document first.',true);return;}
    copying=true;copyControls();copyStatus('Creating drafts…');
    try{
      const result=await api('collection-copy','POST',{...copySelection(),confirmed:true,fingerprint:copyPlan.fingerprint});
      resetCopy();copyStatus('Created '+result.created.length+' drafts. Kept '+result.skipped+' existing pages.');
      await refreshList();
    }catch(error){resetCopy();copyStatus(error.message,true);}
    finally{copying=false;copyControls();}
  });
  const auditDialog=$('audit-dialog');
  let auditReport=null,auditBusy=false,auditIssue=null,auditImage=null;
  function auditStatus(message,error=false){$('audit-status').textContent=message;$('audit-status').classList.toggle('error',error);}
  function auditControls(){
    $('audit-refresh').disabled=auditBusy;$('audit-filter').disabled=auditBusy;
    $('audit-target').disabled=auditBusy;$('audit-anchor').disabled=auditBusy;
    $('audit-choose-image').disabled=auditBusy;$('audit-cancel-repair').disabled=auditBusy;
    $('audit-apply').disabled=auditBusy||!auditIssue||(auditIssue.kind==='link'?!$('audit-target').value:!auditImage);
    auditDialog.querySelectorAll('[data-close]').forEach(button=>button.disabled=auditBusy);
  }
  function hideRepair(){auditIssue=null;auditImage=null;$('audit-repair').hidden=true;auditControls();}
  function makeAuditButton(text,action){
    const button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent=text;button.addEventListener('click',()=>{if(!auditBusy)action();});return button;
  }
  async function openAuditDocument(file,href){
    if(dirty||busy){auditStatus('Save the current document before opening another page.',true);return;}
    auditBusy=true;auditControls();
    try{
      await openDoc(file);auditDialog.close();
      if(href&&!visualMode){
        const index=editor.value.indexOf(href);
        if(index!==-1){editor.focus();editor.setSelectionRange(index,index+href.length);}
      }
    }catch(error){auditStatus(error.message,true);}
    finally{auditBusy=false;auditControls();}
  }
  function updateAuditHeadings(){
    const doc=auditReport?.documents.find(item=>item.file===$('audit-target').value);
    $('audit-anchor').replaceChildren(new Option('Top of page',''),...(doc?.anchors||[]).map(heading=>new Option(heading,heading)));
    auditControls();
  }
  function startRepair(issue){
    auditIssue=issue;auditImage=null;$('audit-repair').hidden=false;
    $('audit-old').textContent=issue.file+' · '+issue.href;
    $('audit-doc-target').hidden=issue.kind!=='link';$('audit-image-target').hidden=issue.kind!=='image';
    $('audit-image-selection').textContent='No image selected';
    $('audit-target').replaceChildren(new Option('Select a published document',''),...auditReport.documents.map(doc=>new Option(doc.title+' — '+doc.file,doc.file)));
    updateAuditHeadings();auditStatus('');auditControls();$('audit-repair').scrollIntoView({block:'nearest'});
  }
  function renderAudit(){
    if(!auditReport)return;
    const summary=$('audit-summary');summary.replaceChildren();
    for(const [label,value] of [['Health score',auditReport.health?.score??'—'],['Published pages',auditReport.pages],['Errors',auditReport.errors.length],['Orphan pages',auditReport.orphan_docs.length]]){
      const stat=document.createElement('div');stat.className='audit-stat';const number=document.createElement('strong');number.textContent=value;const name=document.createElement('span');name.className='muted small';name.textContent=label;stat.append(number,name);summary.append(stat);
    }
    summary.hidden=false;$('audit-content').hidden=false;
    const mode=$('audit-filter').value,list=$('audit-results');list.replaceChildren();
    const files=new Map(auditReport.documents.map(doc=>[doc.path,doc.file]));
    const items=mode==='links'?auditReport.broken_links:mode==='metadata'?auditReport.diagnostics:(auditReport.health?.issues||[]).filter(issue=>issue.severity!=='error').map(issue=>({...issue,file:files.get(issue.path),reason:issue.text}));
    // Display a bounded number at once; a fresh check narrows the list as repairs are saved.
    for(const issue of items.slice(0,200)){
      const row=document.createElement('div');row.className='audit-row';
      const text=document.createElement('div'),name=document.createElement('strong');name.textContent=issue.file||issue.path;
      const reason=document.createElement('p');reason.className='muted small';reason.textContent=issue.reason||issue.message;
      text.append(name,reason);
      if(issue.href){const href=document.createElement('p');href.className='small';href.textContent=issue.href;text.append(href);}
      const actions=document.createElement('div');actions.className='dialog-actions';
      if(issue.file&&docs.includes(issue.file))actions.append(makeAuditButton('Open page',()=>openAuditDocument(issue.file,issue.href)));
      if(mode==='links')actions.append(makeAuditButton('Repair',()=>startRepair(issue)));
      row.append(text,actions);list.append(row);
    }
    if(!items.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No issues in this category.';list.append(empty);}
    if(items.length>200){const limit=document.createElement('p');limit.className='muted small';limit.textContent='Showing 200 of '+items.length+' issues. Repair and rerun the check to see remaining issues.';list.append(limit);}
  }
  async function runAudit(){
    if(auditBusy)return;
    if(dirty||busy){auditStatus('Save the current document before checking.',true);return;}
    auditBusy=true;hideRepair();auditControls();auditStatus('Checking published documentation…');
    try{
      await refreshList();
      auditReport=await api('check','POST');
      const preferred=auditReport.broken_links.length?'links':auditReport.diagnostics.length?'metadata':'quality';
      $('audit-filter').value=preferred;renderAudit();auditStatus('Check complete. External URLs are not requested.');
    }catch(error){auditReport=null;$('audit-summary').hidden=true;$('audit-content').hidden=true;auditStatus(error.message,true);}
    finally{auditBusy=false;auditControls();}
  }
  $('audit-refresh').addEventListener('click',runAudit);
  $('audit-filter').addEventListener('change',()=>{hideRepair();renderAudit();});
  $('audit-target').addEventListener('change',updateAuditHeadings);
  $('audit-cancel-repair').addEventListener('click',hideRepair);
  $('audit-choose-image').addEventListener('click',()=>openMedia(item=>{auditImage=item;$('audit-image-selection').textContent=item.url;auditControls();},false,true));
  $('audit-apply').addEventListener('click',async()=>{
    if(auditBusy||!auditIssue||dirty||busy)return;
    auditBusy=true;auditControls();auditStatus('Preparing correction…');
    try{
      const issue=auditIssue;
      const doc=await api('document?path='+encodeURIComponent(issue.file));
      const target=issue.kind==='link'?{path:$('audit-target').value,anchor:$('audit-anchor').value}:auditImage;
      const correction=await api('link-repair','POST',{path:doc.path,version:doc.version,kind:issue.kind,href:issue.href,target});
      auditDialog.close();setDocument(doc);editor.value=correction.raw;markDirty();if(visualMode)refreshVisual();
      else{const index=editor.value.indexOf(correction.destination);if(index!==-1){editor.focus();editor.setSelectionRange(index,index+correction.destination.length);}}
      show('Correction staged. Review the document and save to keep it.');
    }catch(error){auditStatus(error.message,true);}
    finally{auditBusy=false;auditControls();}
  });
  auditDialog.addEventListener('cancel',event=>{if(auditBusy)event.preventDefault();});
  function openBuild(mode) {
    if (dirty || busy) { show('Save your changes before checking or exporting.',true); return; }
    buildMode = mode;
    $('build-heading').textContent = mode === 'check' ? 'Check documentation' : 'Export documentation';
    $('build-mode-label').hidden = mode === 'check'; $('run-build').textContent = mode === 'check' ? 'Run check' : 'Export';
    $('build-output').hidden = true; $('build-output').textContent = '';
    $('build-dialog').showModal();
  }
  $('check-button').addEventListener('click', () => {if(dirty||busy){show('Save the current document before checking.',true);return;}auditDialog.showModal();runAudit();});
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
  function canCloseSettings(){
    if(savingSettings||indexingSettings)return false;
    return !settings||!Object.keys(settingsChanges()).length||window.confirm('Discard unsaved site settings?');
  }
  $('settings-dialog').addEventListener('cancel',event=>{if(!canCloseSettings())event.preventDefault();});
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => {
    if(button.dataset.close==='settings-dialog'&&!canCloseSettings())return;
    if(button.dataset.close==='collection-copy-dialog'&&copying)return;
    if(button.dataset.close==='media-dialog'&&mediaLoading)return;
    if(button.dataset.close==='audit-dialog'&&auditBusy)return;
    $(button.dataset.close).close();
  }));
  window.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if(mediaDialog.open||auditDialog.open)return; if($('settings-dialog').open)$('settings-form').requestSubmit();else save(); } });
  window.addEventListener('beforeunload', event => { if (dirty || ($('settings-dialog').open && settings && Object.keys(settingsChanges()).length)) { event.preventDefault(); event.returnValue = ''; } });
  async function initialize() {
    if (!token) throw new Error('Open the session URL printed by ncmds studio.');
    await refreshList(); if (docs[0]) await openDoc(docs[0]); else setDocument(null);
  }
  initialize().catch(error => { show(error.message,true); document.querySelectorAll('button').forEach(button => button.disabled = true); });
})();
