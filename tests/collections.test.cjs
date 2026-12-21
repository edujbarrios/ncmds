const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const yaml = require('js-yaml');
const {parseCollections,collectionLinks} = require('../dist/src/collections.js');
const root=path.resolve(__dirname,'..');
const documentation={default_collection:'v2-es',collections:[
  {id:'v1-en',version:'1',language:'en',path:'v1/en'},
  {id:'v2-en',version:'2',language:'en',path:'v2/en'},
  {id:'v2-es',version:'2',language:'es',path:'v2/es',ui_text:{sidebar_title:'Documentación'}}
]};
test('collections validate uniqueness and match counterpart pages',()=>{
  const parsed=parseCollections(documentation);
  assert.equal(parsed.defaultId,'v2-es');
  assert.equal(collectionLinks(parsed.items,['v2/es/setup','v2/en/setup'],'v2/es/setup')[0].target,'v2/en/setup');
  assert.throws(()=>parseCollections({collections:[documentation.collections[0],{...documentation.collections[1],path:'v1/en/guide'}]}),/non-overlapping/);
});
test('collections scope sidebar, search and AI context; static exports include aliases and locale',async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-collections-'));const original=process.cwd();
  fs.mkdirSync(path.join(temp,'config'));fs.cpSync(path.join(root,'templates'),path.join(temp,'templates'),{recursive:true});
  fs.writeFileSync(path.join(temp,'config/config.yaml'),yaml.dump({site_name:'Collections',documentation,ai_chat:{enabled:true,api_key:'mock',api_url:'https://example.invalid/v1/chat/completions',model:'test'}}));
  for (const [folder,text] of [['v1/en','OLD_VERSION'],['v2/en','EN_VERSION'],['v2/es','ES_VERSION']]){
    fs.mkdirSync(path.join(temp,'docs',folder),{recursive:true});
    fs.writeFileSync(path.join(temp,'docs',folder,'01-setup.md'),'# Authentication '+text+'\nAuthentication token '+text);
  }
  let server;const nativeFetch=globalThis.fetch;
  try{
    process.chdir(temp);const {default:app,staticSnapshot}=require('../dist/src/app.js');
    server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;
    assert.equal((await fetch(origin+'/docs',{redirect:'manual'})).headers.get('location'),'/docs/v2/es/01-setup');
    const page=await (await fetch(origin+'/docs/v2/es/01-setup')).text();
    assert.match(page,/<html lang="es">/);assert.match(page,/data-collection="v2-es"/);assert.match(page,/Documentación/);
    assert.match(page,/hreflang="en" href="\/docs\/v2\/en\/01-setup"/);
    const results=await (await fetch(origin+'/api/search?q=authentication&collection=v2-es')).json();
    assert.deepEqual(results.results.map(r=>r.path),['v2/es/01-setup']);
    globalThis.fetch=async (url,init)=>{
      if(String(url).startsWith('https://example.invalid/')){
        assert.match(init.body,/ES_VERSION/);assert.doesNotMatch(init.body,/OLD_VERSION|EN_VERSION/);
        return Response.json({choices:[{message:{content:'Answer [1]'}}]});
      }return nativeFetch(url,init);
    };
    const ai=await (await fetch(origin+'/api/ai-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'authentication token',page_path:'v2/es/01-setup'})})).json();
    assert.equal(ai.success,true);assert.ok(ai.sources.every(source=>source.url.startsWith('/docs/v2/es/')));
    const snapshot=staticSnapshot();
    assert.equal(snapshot.firstUrl,'/docs/v2/es/01-setup');assert.ok(snapshot.aliases.some(a=>a.path==='v2/es'));assert.equal(snapshot.search.find(row=>row.path==='v2/es/01-setup').collection,'v2-es');
  }finally{globalThis.fetch=nativeFetch;if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}process.chdir(original);fs.rmSync(temp,{recursive:true,force:true});}
});
