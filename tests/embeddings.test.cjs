const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const yaml=require('js-yaml');
const { buildRetrievalIndex, retrieve, passageKey }=require('../dist/src/retrieval.js');
const { generateSemanticIndex, semanticScores }=require('../dist/src/embeddings.js');
const { GapAnalytics }=require('../dist/src/gaps.js');

test('semantic index validates provider results, supports synonyms and ignores stale public passages',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-embeddings-'));
  const filename=path.join(dir,'semantic-index.json');
  const settings={enabled:true,api_url:'https://example.invalid/v1/embeddings',model:'test',auth:'none',min_similarity:.8};
  const sections=[{path:'auth',title:'Access',heading:'Credentials',url:'/docs/auth',text:'Use a password.'},{path:'db',title:'Database',heading:'Storage',url:'/docs/db',text:'Data persistence.'}];
  const index=buildRetrievalIndex(sections);
  const old=globalThis.fetch;
  let calls=0;
  try {
    globalThis.fetch=async (url,options)=>{
      calls++; assert.equal(String(url),settings.api_url); assert.equal(options.redirect,'error');
      assert.equal(options.headers.Authorization,undefined);
      const {input,model}=JSON.parse(options.body);assert.equal(model,'test');
      return Response.json({data:input.map((text,i)=>({index:i,embedding:/Access|login/.test(text)?[1,0]:[0,1]})).reverse()});
    };
    assert.deepEqual(await generateSemanticIndex(index,settings,filename),{passages:2,dimensions:2});
    const scores=await semanticScores(index,'login',settings,filename);
    assert.deepEqual([...scores.keys()],[passageKey(index.entries[0])]);
    assert.equal(retrieve(index,'login').sources.length,0);
    assert.equal(retrieve(index,'login','','',8000,5,scores).sources[0].url,'/docs/auth');
    const changed=buildRetrievalIndex([{...sections[0],text:'Changed access instructions.'}]);
    const before=calls;
    assert.equal(await semanticScores(changed,'login',settings,filename),undefined);
    assert.equal(await semanticScores(index,'login',{...settings,model:'other'},filename),undefined);
    assert.equal(calls,before);
    globalThis.fetch=async()=>Response.json({data:[{index:0,embedding:[0,0]}]});
    assert.equal(await semanticScores(index,'login',settings,filename),undefined);
    assert.doesNotMatch(fs.readFileSync(filename,'utf8'),/Use a password|example.invalid/);
  }finally{globalThis.fetch=old;fs.rmSync(dir,{recursive:true,force:true});}
});

test('semantic search API is explicit, falls back, respects filters and reports anonymous retrieval misses',async()=>{
  const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-semantic-api-'));
  const previous=process.cwd(), originalFetch=globalThis.fetch;
  const settings={enabled:true,api_url:'https://example.invalid/v1/embeddings',model:'test',auth:'none',min_similarity:.8};
  let server, calls=0;
  try {
    fs.mkdirSync(path.join(temp,'config'));fs.mkdirSync(path.join(temp,'docs'));
    fs.cpSync(path.join(root,'templates'),path.join(temp,'templates'),{recursive:true});
    fs.writeFileSync(path.join(temp,'config/config.yaml'),yaml.dump({site_name:'Semantic',ai_chat:{enabled:true,api_key:'mock',api_url:'https://example.invalid/v1/chat/completions',model:'test',embeddings:settings,gap_analytics:true}}));
    fs.writeFileSync(path.join(temp,'docs/01-auth.md'),'---\ntags: [api]\n---\n# Credentials\nUse a password.');
    fs.writeFileSync(path.join(temp,'docs/02-storage.md'),'# Storage\nStore data.');
    fs.writeFileSync(path.join(temp,'docs/03-draft.md'),'---\ndraft: true\n---\n# SECRET_DRAFT\nHidden');
    process.chdir(temp);
    const {default:app,buildSemanticIndex,staticSnapshot}=require('../dist/src/app.js');
    globalThis.fetch=async(url,options)=>{
      if(String(url)===settings.api_url){
        calls++;
        const {input}=JSON.parse(options.body);
        assert.ok(input.every(text=>!text.includes('SECRET_DRAFT')));
        return Response.json({data:input.map((text,index)=>({index,embedding:/Credentials|login/.test(text)?[1,0]:/Storage/.test(text)?[0,1]:[-1,0]}))});
      }
      if(String(url).includes('example.invalid'))throw Error('Chat should not be called for a miss');
      return originalFetch(url,options);
    };
    await buildSemanticIndex();
    server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
    const origin='http://127.0.0.1:'+server.address().port;
    const search=async(query)=>await (await fetch(origin+'/api/search?'+query)).json();
    const before=calls;
    assert.equal((await search('q=login')).results.length,0); assert.equal(calls,before);
    const result=await search('q=login&semantic=true');
    assert.equal(result.semantic,true);assert.equal(result.results[0].path,'01-auth');
    assert.equal((await search('q=login&semantic=true&tag=other')).results.length,0);
    const reply=await(await fetch(origin+'/api/ai-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'unique-unanswered-query',page_path:'01-auth'})})).json();
    assert.equal(reply.sources.length,0);
    const report=await (await fetch(origin+'/api/insights')).json();
    assert.equal(report.gap_report.no_source_requests,1);assert.equal(report.gap_report.contexts[0].path,'01-auth');
    assert.doesNotMatch(JSON.stringify(report.gap_report),/unique-unanswered-query/);
    const insights=await (await fetch(origin+'/insights')).text();assert.match(insights,/Documentation gaps/);
    assert.doesNotMatch(staticSnapshot().insights,/Documentation gaps/);
    fs.unlinkSync(path.join(temp,'config/semantic-index.json'));
    const fallback=await search('q=Credentials&semantic=true');
    assert.equal(fallback.semantic,false);assert.equal(fallback.results[0].path,'01-auth');
  }finally{globalThis.fetch=originalFetch;if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}process.chdir(previous);fs.rmSync(temp,{recursive:true,force:true});}
});

test('gap analytics never exposes extra navigation fields or unknown page contexts',()=>{
  const gaps=new GapAnalytics();gaps.record('public');gaps.record('removed');gaps.record('');
  assert.deepEqual(gaps.report([{path:'public',title:'Public',file:'private-field'}]),{no_source_requests:3,affected_pages:1,contexts:[{path:'public',title:'Public',count:1}],persistence:'process-local'});
});
