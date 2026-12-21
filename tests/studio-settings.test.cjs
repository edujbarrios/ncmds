const test=require('node:test');
const assert=require('node:assert/strict');
const yaml=require('js-yaml');
const {patchSettings,settingsModel}=require('../dist/src/studio-settings.js');
const parse=raw=>yaml.load(raw,{schema:yaml.JSON_SCHEMA});

test('settings save updates only changed values, keeps comments, custom mappings and environment placeholders',()=>{
  const raw='# Site config\nsite_name: "Original" # keep inline\nauthor: ${DOC_AUTHOR}\ntheme:\n  # custom color\n  dark:\n    primary_color: "#abcdef"\n  extra: keep\nhero:\n  cards:\n    list: [{title: Example, url: /docs}]\nai_chat:\n  api_key: ${SECRET_PROVIDER_KEY}\n';
  const next=patchSettings(raw,{'site_name':'Updated','theme.preset':'teal','sections.toc':false},false);
  assert.match(next,/# Site config/);assert.match(next,/# keep inline/);assert.match(next,/# custom color/);
  const old=parse(raw),changed=parse(next);
  assert.deepEqual(changed,{...old,site_name:'Updated',theme:{...old.theme,preset:'teal'},sections:{toc:false}});
  const model=settingsModel(changed,false);
  assert.equal(model.values.author,'${DOC_AUTHOR}');
  assert.doesNotMatch(JSON.stringify(model),/SECRET_PROVIDER_KEY/);
  assert.equal(patchSettings(next,{'site_name':'Updated','theme.preset':'teal'},false),next);
});

test('invalid field types and unknown fields cannot modify configuration',()=>{
  const raw='site_name: Example\n';
  for(const changes of [{'site_name':''},{'sections.search':'false'},{'theme.preset':'unknown'},{'theme.dark.primary_color':'red'},{'logo.width':9999},{'logo.image_path':'javascript:alert(1)'},{'html.language':'invalid_lang'},{'ai_chat.api_key':'key'},JSON.parse('{"__proto__":{}}')]){
    assert.throws(()=>patchSettings(raw,changes,false),/Invalid|Unknown/);
  }
  assert.equal(patchSettings(raw,{'theme.dark.primary_color':null},false),raw);
});

test('unsupported YAML edits fail closed instead of changing aliases or other settings',()=>{
  const raw='site_name: Example\nshared: &shared\n  preset: navy\ntheme: *shared\n';
  assert.throws(()=>patchSettings(raw,{'theme.preset':'teal'},false),/cannot be changed safely/);
  const raw2='site_name: Example\ntheme: disabled\n';
  assert.throws(()=>patchSettings(raw2,{'theme.preset':'teal'},false),/not a mapping/);
});
