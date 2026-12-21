const test=require('node:test');
const assert=require('node:assert/strict');
const yaml=require('js-yaml');
const {collectionModel,patchCollections}=require('../dist/src/studio-collections.js');
const {patchSettings,settingsModel}=require('../dist/src/studio-settings.js');
const {parseCollections}=require('../dist/src/collections.js');
const load=raw=>yaml.load(raw,{schema:yaml.JSON_SCHEMA});
const row=(id,version,language,path,originalIndex=null)=>({id,version,language,path,originalIndex,label:'',ui_text:{}});
test('Studio enables collections and global interface translations without editing other YAML',()=>{
  const raw='# Keep\nsite_name: Test\nai_chat:\n  api_key: PRIVATE\n';
  const collections={enabled:true,defaultId:'v2-es',rows:[row('v1-en','1','en','v1/en'),row('v2-es','2','es','v2/es')]};
  collections.rows[1].ui_text={sidebar_title:'Documentación'};
  const result=patchSettings(raw,{'documentation.collections':collections,'ui_text.nav_next':'Siguiente'},false);
  assert.match(result,/# Keep/);
  const config=load(result),parsed=parseCollections(config.documentation);
  assert.equal(parsed.defaultId,'v2-es');assert.equal(parsed.items[1].ui_text.sidebar_title,'Documentación');
  assert.equal(config.ui_text.nav_next,'Siguiente');assert.equal(config.ai_chat.api_key,'PRIVATE');
  const model=settingsModel(config,false);
  assert.equal(model.values['documentation.collections'].enabled,true);
  assert.doesNotMatch(JSON.stringify(model),/PRIVATE/);
  assert.equal(patchCollections(result,collectionModel(config)),result);
});
test('collection edits keep unknown properties, comments, override labels and unrelated blocks',()=>{
  const raw='site_name: Test\ndocumentation:\n  # default comment\n  default_collection: v1-en\n  custom: untouched\n  collections:\n    # entry note\n    - id: v1-en\n      version: "1"\n      language: en\n      path: v1/en\n      extra: keep\n      ui_text:\n        sidebar_title: Original # label note\n        custom_label: Keep me\n    - id: v2-en\n      version: "2"\n      language: en\n      path: v2/en\n';
  const cfg=load(raw);const model=collectionModel(cfg);
  model.rows[0].label='Legacy';model.rows[0].ui_text.sidebar_title='Older docs';
  model.rows[1].language='es';model.rows[1].path='v2/es';model.rows[1].id='v2-es';
  model.rows.reverse();model.defaultId='v2-es';
  const result=patchCollections(raw,model),after=load(result);
  assert.match(result,/# default comment/);assert.match(result,/# entry note/);assert.match(result,/# label note/);
  assert.equal(after.documentation.custom,'untouched');assert.equal(after.documentation.collections[1].extra,'keep');
  assert.equal(after.documentation.collections[1].ui_text.custom_label,'Keep me');
  assert.equal(after.documentation.collections[1].ui_text.sidebar_title,'Older docs');
  assert.equal(parseCollections(after.documentation).defaultId,'v2-es');
  assert.throws(()=>patchCollections(result,{enabled:false,rows:[],defaultId:''}),/additional settings/);
});
test('invalid configurations fail validation, removing collections never requires deleting documents',()=>{
  const raw='site_name: Example\n';
  const good=row('v1','1','en','v1');
  for(const rows of [[good,row('v2','2','en','v1/en')],[good,row('v1','2','es','v2')],[row('v1','1','bad_locale','v1')],[]]){
    assert.throws(()=>patchCollections(raw,{enabled:true,rows,defaultId:'v1'}));
  }
  assert.throws(()=>patchCollections(raw,{enabled:true,rows:[good],defaultId:'missing'}),/must refer/);
  const next=patchCollections(raw,{enabled:true,rows:[good],defaultId:'v1'});
  const disabled=patchCollections(next,{enabled:false,rows:[],defaultId:''});
  assert.deepEqual(load(disabled),load(raw));
});
