const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createStudioApp}=require('../dist/src/studio.js');
const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==';
const bytes=Buffer.from(pixel,'base64');

test('Studio media library reuses safe shared and document images',async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-media-'));
  const write=(name,raw)=>{const file=path.join(temp,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,raw);};
  write('config/config.yaml','site_name: Test\n');write('docs/guides/index.md','# Hello\n');
  write('docs/guides/local.png',bytes);write('docs/.hidden.png',bytes);
  write('public/images/nested/existing.png',bytes);write('public/images/unsafe.svg','<svg/>');
  write('secret.png',bytes);
  if(process.platform!=='win32')fs.symlinkSync(path.join(temp,'secret.png'),path.join(temp,'public/images/link.png'));
  const server=createStudioApp(temp,'token').listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const call=(endpoint,method='GET',body)=>fetch(origin+'/api/'+endpoint,{method,headers:{Authorization:'Bearer token','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  try{
    assert.equal((await fetch(origin+'/api/images')).status,401);
    const list=await (await call('images')).json();
    assert.deepEqual(list.images.map(i=>i.url),['/static/images/nested/existing.png','/docs-assets/guides/local.png']);
    const local=await (await call('images/preview?scope=docs&path=guides%2Flocal.png')).json();
    assert.equal(local.data,'data:image/png;base64,'+pixel);
    assert.equal((await call('images/preview?scope=docs&path=..%2Fsecret.png')).status,400);
    assert.equal((await call('images/preview?scope=public&path=unsafe.svg')).status,400);
    if(process.platform!=='win32')assert.equal((await call('images/preview?scope=public&path=link.png')).status,403);
    assert.equal((await call('image','POST',{name:'fake.png',data:Buffer.from('<html>wrong format</html>').toString('base64')})).status,400);
    const upload=await call('image','POST',{name:'two (2).png',data:pixel});
    assert.equal(upload.status,201);
    assert.equal((await upload.json()).url,'/static/images/two%20%282%29.png');
    assert.equal((await call('image','POST',{name:'two (2).png',data:pixel})).status,409);
    assert.deepEqual(fs.readFileSync(path.join(temp,'public/images/two (2).png')),bytes);
    const rendered=await (await call('preview','POST',{path:'guides/index.md',raw:'![Local](/docs-assets/guides/local.png)\n\n![Public](/static/images/two%20%282%29.png)'})).json();
    assert.equal((rendered.html.match(/data:image\/png;base64,/g)||[]).length,2);
    assert.match(rendered.html,/alt="Local"/);
    const invalid=await (await call('preview','POST',{path:'index.md',raw:'![Unknown root](/guides/local.png)'})).json();
    assert.doesNotMatch(invalid.html,/data:image/);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(temp,{recursive:true,force:true});}
});
