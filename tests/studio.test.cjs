const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const yaml = require('js-yaml');
const { createStudioApp } = require('../dist/src/studio.js');

test('Studio safely edits Markdown and YAML, uploads images and detects conflicting writes', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-studio-'));
  fs.mkdirSync(path.join(temp,'config')); fs.mkdirSync(path.join(temp,'docs'));
  const config = path.join(temp,'config/config.yaml');
  fs.writeFileSync(config,'site_name: Test\nauthor: Test team\ndescription: Test docs\nai_chat:\n  api_key: SECRET\n');
  const app = createStudioApp(temp,'test-token');
  const server = app.listen(0,'127.0.0.1');
  await new Promise((resolve,reject) => {server.once('listening',resolve);server.once('error',reject);});
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = (endpoint, method='GET', body) => fetch(base+'/api/'+endpoint,{method,headers:{Authorization:'Bearer test-token','Content-Type':'application/json'},...(body ? {body:JSON.stringify(body)} : {})});
  try {
    assert.equal((await fetch(base+'/')).status,200);
    assert.equal((await fetch(base+'/studio.js')).status,200);
    assert.equal((await fetch(base+'/api/documents')).status,401);
    assert.equal((await fetch(base+'/api/documents',{headers:{authorization:'Bearer test-token',origin:'https://foreign.example'}})).status,403);
    assert.equal((await call('document','POST',{path:'../private.md'})).status,400);
    const created = await call('document','POST',{path:'guides/01-guide.md',raw:'---\ncustom: preserve\n---\n# Guide\n<script>alert(1)</script>'});
    assert.equal(created.status,201);
    const doc = await created.json();
    assert.equal((await call('document','POST',{path:doc.path})).status,409);
    assert.equal((await call('document','PUT',{path:doc.path,raw:'# Changed',version:'conflict'})).status,409);
    const saved = await call('document','PUT',{path:doc.path,raw:doc.raw,version:doc.version,metadata:{title:'New guide',tags:'api, tutorial',order:2}});
    assert.equal(saved.status,200);
    const savedDoc = await saved.json();
    assert.match(savedDoc.raw,/custom: preserve/);
    assert.deepEqual(savedDoc.metadata.tags,['api','tutorial']);
    const preview = await (await call('preview','POST',{path:doc.path,raw:savedDoc.raw})).json();
    assert.match(preview.html, /<h1[^>]*>Guide<\/h1>/);
    assert.doesNotMatch(preview.html, /<script>/);
    const moved = await call('document/move','POST',{path:doc.path,destination:'02-guide.md',version:savedDoc.version});
    assert.equal(moved.status,200);
    const movedDoc = await moved.json();
    assert.deepEqual((await (await call('documents')).json()).documents,['02-guide.md']);
    const settings = await (await call('settings')).json();
    assert.doesNotMatch(JSON.stringify(settings), /SECRET/);
    assert.equal((await call('settings','PUT',{...settings,site_name:'Changed',preset:'teal',mode:'light'})).status,200);
    const newConfig = yaml.load(fs.readFileSync(config,'utf8'));
    assert.equal(newConfig.site_name,'Changed');
    assert.equal(newConfig.ai_chat.api_key,'SECRET');
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==';
    assert.equal((await call('image','POST',{name:'pixel.png',data:pixel})).status,201);
    assert.equal((await call('image','POST',{name:'bad.html',data:pixel})).status,400);
    const imagePreview = await (await call('preview','POST',{path:'02-guide.md',raw:'![Pixel](/static/images/pixel.png)'})).json();
    assert.match(imagePreview.html,/data:image\/png;base64,/);
    if (process.platform !== 'win32') {
      fs.writeFileSync(path.join(temp,'secret.md'),'secret');
      fs.symlinkSync(path.join(temp,'secret.md'),path.join(temp,'docs','link.md'));
      assert.equal((await call('document?path=link.md')).status,403);
      assert.equal((await call('document','PUT',{path:'link.md',raw:'changed',version:'bad'})).status,403);
      assert.equal(fs.readFileSync(path.join(temp,'secret.md'),'utf8'),'secret');
    }
    assert.equal((await call('document','DELETE',{path:movedDoc.path,version:movedDoc.version})).status,200);
    assert.equal(fs.existsSync(path.join(temp,'docs/02-guide.md')),false);
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(temp,{recursive:true,force:true});}
});
