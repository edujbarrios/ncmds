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
    const start = editor.selectionStart, end = editor.selectionEnd;
    editor.setRangeText(text, start, end, 'end'); editor.focus(); markDirty();
  }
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
