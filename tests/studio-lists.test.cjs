const test=require('node:test');
const assert=require('node:assert/strict');
const yaml=require('js-yaml');
const {patchSettings,settingsModel}=require('../dist/src/studio-settings.js');
const load=raw=>yaml.load(raw,{schema:yaml.JSON_SCHEMA});
const model=raw=>settingsModel(load(raw),false).values;
const row=(values,children)=>({originalIndex:null,values,...(children?{children}:{})});

test('edit inherited homepage and header links without materializing other defaults',()=>{
  const raw='# Keep\nsite_name: Test\n';
  const values=model(raw);
  assert.equal(values['hero.buttons'][0].values.text,'Read the docs');
  assert.equal(patchSettings(raw,{'hero.buttons':values['hero.buttons']},false),raw);
  const links=[row({text:'Guide',url:'/docs/guide',external:false}),row({text:'Project',url:'https://example.com',external:true})];
  const next=patchSettings(raw,{'header.links':links,'hero.buttons':[]},false);
  assert.deepEqual(load(next),{site_name:'Test',header:{links:[{text:'Guide',url:'/docs/guide',external:false},{text:'Project',url:'https://example.com',external:true}]},hero:{buttons:[]}});
  assert.match(next,/# Keep/);
});
test('reordering nested footer entries preserves unknown properties and comments',()=>{
  const raw='site_name: Test\nfooter:\n  links:\n    # group comment\n    - title: Help\n      extra: keep\n      items:\n        - text: Guide # link comment\n          url: /docs\n          custom: abc\n        - text: Home\n          url: /\n    - title: Other\n      items: []\nai_chat:\n  api_key: PRIVATE\n';
  const groups=model(raw)['footer.links'];
  groups[0].children.reverse();groups[0].children[1].values.text='Updated';
  groups.reverse();
  const next=patchSettings(raw,{'footer.links':groups},false);
  assert.match(next,/# group comment/);assert.match(next,/# link comment/);
  const parsed=load(next);assert.equal(parsed.footer.links[1].extra,'keep');
  assert.equal(parsed.footer.links[1].items[1].custom,'abc');assert.equal(parsed.footer.links[1].items[1].text,'Updated');
  assert.equal(parsed.ai_chat.api_key,'PRIVATE');
});
test('reject unsafe or invalid links and stale list references; keep unchanged advanced values',()=>{
  const raw='site_name: Test\n';
  for(const url of ['javascript:alert(1)','//example.com','/\\evil.com','/%2fevil.com','https://user:pass@example.com','']){
    assert.throws(()=>patchSettings(raw,{'header.links':[row({text:'Link',url,external:false})]},false));
  }
  assert.throws(()=>patchSettings(raw,{'header.links':[{originalIndex:9,values:{text:'Link',url:'/docs',external:false}}]},false));
  assert.throws(()=>patchSettings(raw,{'header.links':[row({text:'',url:'/docs',external:false})]},false));
  const advanced='site_name: Test\nhero:\n  buttons:\n    - text: Old\n      url: relative-link\n      icon: custom-icon\n      custom: keep\n';
  const buttons=model(advanced)['hero.buttons'];buttons[0].values.text='New';
  const result=patchSettings(advanced,{'hero.buttons':buttons},false);
  assert.equal(load(result).hero.buttons[0].icon,'custom-icon');
  assert.equal(load(result).hero.buttons[0].url,'relative-link');
});
