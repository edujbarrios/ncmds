const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const MarkdownIt=require('markdown-it');
const {repairDestination}=require('../dist/src/studio-repair.js');
const {createStudioApp}=require('../dist/src/studio.js');
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==','base64');

test('link repair changes exactly one visible destination and preserves other text',()=>{
  const md=new MarkdownIt({html:false,linkify:true});
  assert.equal(repairDestination(md,'[Guide](missing.md)\n\n`missing.md`','link','missing.md','/docs/guide'),'[Guide](/docs/guide)\n\n`missing.md`');
  assert.equal(repairDestination(md,'[Guide][ref]\n\n[ref]: missing.md','link','missing.md','/docs/guide'),'[Guide][ref]\n\n[ref]: /docs/guide');
  assert.equal(repairDestination(md,'[A](missing.md) [B](missing.md)','link','missing.md','/docs/guide'),null);
  assert.equal(repairDestination(md,'`[A](missing.md)`','link','missing.md','/docs/guide'),null);
  assert.equal(repairDestination(md,'![Diagram](missing.png)','image','missing.png','/static/images/diagram.png'),'![Diagram](/static/images/diagram.png)');
});

test('Studio checks saved docs and stages safe link repairs without writing files',async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-audit-'));
  const write=(name,raw)=>{const file=path.join(temp,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,raw);};
  const source='---\ntitle: Index\n---\n# Index\n\n[Guide](missing.md)\n\n![Diagram](missing.png)\n';
  write('config/config.yaml','site_name: Test\n');write('docs/01-index.md',source);
  write('docs/02-guide.md','# Guide\n\n## Install\n');
  write('docs/03-draft.md','---\ndraft: true\n---\n[Broken](also-missing.md)');
  write('public/images/diagram.png',pixel);
  const server=createStudioApp(temp,'token').listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const call=(endpoint,method='GET',body)=>fetch(origin+'/api/'+endpoint,{method,headers:{Authorization:'Bearer token','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  try{
    assert.equal((await fetch(origin+'/api/check',{method:'POST'})).status,401);
    const response=await call('check','POST');assert.equal(response.status,200);
    const report=await response.json();assert.equal(report.pages,2);
    assert.deepEqual(report.broken_links.map(i=>[i.kind,i.file,i.href]),[['link','01-index.md','missing.md'],['image','01-index.md','missing.png']]);
    assert.deepEqual(report.documents.find(item=>item.file==='02-guide.md').anchors,['guide','install']);
    const doc=await (await call('document?path=01-index.md')).json();
    const repair={path:doc.path,version:doc.version,kind:'link',href:'missing.md',target:{path:'02-guide.md',anchor:'install'}};
    assert.equal((await call('link-repair','POST',{...repair,version:'stale'})).status,409);
    assert.equal((await call('link-repair','POST',{...repair,target:{path:'03-draft.md'}})).status,400);
    assert.equal((await call('link-repair','POST',{...repair,target:{path:'02-guide.md',anchor:'absent'}})).status,409);
    const staged=await call('link-repair','POST',repair);assert.equal(staged.status,200);
    const result=await staged.json();assert.equal(result.destination,'/docs/02-guide#install');assert.equal(result.raw,source.replace('missing.md','/docs/02-guide#install'));
    assert.equal(fs.readFileSync(path.join(temp,'docs/01-index.md'),'utf8'),source);
    const save=await call('document','PUT',{path:doc.path,raw:result.raw,version:doc.version});assert.equal(save.status,200);
    const saved=await save.json();
    const image=await call('link-repair','POST',{path:doc.path,version:saved.version,kind:'image',href:'missing.png',target:{scope:'public',path:'diagram.png'}});
    assert.equal(image.status,200);const prepared=await image.json();
    assert.equal(prepared.destination,'/static/images/diagram.png');
    assert.equal((await call('document','PUT',{path:doc.path,raw:prepared.raw,version:saved.version})).status,200);
    const checked=await (await call('check','POST')).json();assert.deepEqual(checked.broken_links,[]);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(temp,{recursive:true,force:true});}
});
