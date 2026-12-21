const test=require('node:test');
const assert=require('node:assert/strict');
const yaml=require('js-yaml');
const {patchSettings,settingsModel}=require('../dist/src/studio-settings.js');
const parse=raw=>yaml.load(raw,{schema:yaml.JSON_SCHEMA});
test('AI settings expose configuration but never provider secrets or credential-bearing URLs',()=>{
  const raw='site_name: Test\nai_chat:\n  api_key: PRIVATE_CHAT_KEY\n  api_url: https://example.invalid/chat?token=PRIVATE_QUERY\n  headers:\n    x-private: PRIVATE_HEADER\n  embeddings:\n    api_key: PRIVATE_EMBEDDING_KEY\n';
  const model=settingsModel(parse(raw),false);
  assert.doesNotMatch(JSON.stringify(model),/PRIVATE_[A-Z_]+/);
  assert.equal(model.values['ai_chat.api_url'],'');
  assert.ok(model.hiddenEndpoints.includes('ai_chat.api_url'));
  assert.equal(model.credentialStatuses['ai_chat.credential'].yaml,'existing configured value');
  assert.equal(model.values['ai_chat.credential'],'keep');
  const next=patchSettings(raw,{'ai_chat.ui.button_text':'Ask docs'},false),cfg=parse(next);
  assert.equal(cfg.ai_chat.api_key,'PRIVATE_CHAT_KEY');
  assert.equal(cfg.ai_chat.api_url,'https://example.invalid/chat?token=PRIVATE_QUERY');
  assert.equal(cfg.ai_chat.headers['x-private'],'PRIVATE_HEADER');
  assert.equal(cfg.ai_chat.embeddings.api_key,'PRIVATE_EMBEDDING_KEY');
});

test('AI config and embedding provider can be configured independently using environment references',()=>{
  const raw='# Existing site\nsite_name: Test\nai_chat:\n  # key comment\n  api_key: old-key\n  auth: bearer\n  behavior:\n    temperature: 0.6\n';
  const next=patchSettings(raw,{
    'ai_chat.enabled':true,'ai_chat.protocol':'anthropic','ai_chat.api_url':'https://api.anthropic.com/v1/messages',
    'ai_chat.model':'example','ai_chat.allowed_models':'example-two\nexample-three,example-two','ai_chat.auth':'',
    'ai_chat.credential':'environment','ai_chat.behavior.temperature':null,
    'ai_chat.embeddings.enabled':true,'ai_chat.embeddings.api_url':'https://example.invalid/v1/embeddings',
    'ai_chat.embeddings.model':'embed-test','ai_chat.embeddings.min_similarity':0.7,
    'ai_chat.embeddings.credential':'environment','ai_chat.gap_analytics':true
  },false);
  const cfg=parse(next);
  assert.equal(cfg.ai_chat.api_key,'${NCMDS_AI_API_KEY}');assert.equal(cfg.ai_chat.auth,undefined);
  assert.deepEqual(cfg.ai_chat.allowed_models,['example-two','example-three']);
  assert.equal(cfg.ai_chat.behavior.temperature,null);
  assert.equal(cfg.ai_chat.embeddings.api_key,'${NCMDS_EMBEDDINGS_API_KEY}');
  assert.equal(cfg.ai_chat.embeddings.min_similarity,0.7);
  assert.equal(cfg.ai_chat.gap_analytics,true);
  assert.match(next,/# key comment/);
  const model=settingsModel(cfg,false);
  assert.equal(model.values['ai_chat.behavior.temperature'],null);
  const cleared=patchSettings(next,{'ai_chat.credential':'clear'},false);
  assert.equal(parse(cleared).ai_chat.api_key,undefined);
  assert.equal(parse(cleared).ai_chat.embeddings.api_key,'${NCMDS_EMBEDDINGS_API_KEY}');
});

test('unsafe endpoints, direct credential writes and incomplete semantic settings reject without network calls',()=>{
  const raw='site_name: Test\n';
  for(const changes of [
    {'ai_chat.api_key':'secret'},{'ai_chat.credential':'literal-secret'},{'ai_chat.embeddings.api_key':'secret'},
    {'ai_chat.api_url':'https://user:pass@example.invalid/chat'},{'ai_chat.api_url':'https://example.invalid/chat?key=secret'},{'ai_chat.api_url':'https://example.invalid/chat?api-version=secret'},
    {'ai_chat.api_url':'file:///etc/passwd'},{'ai_chat.embeddings.api_url':'https://example.invalid/v1/embeddings?api-version=1'},
    {'ai_chat.embeddings.enabled':true},{'ai_chat.embeddings.min_similarity':0.1},{'ai_chat.enabled':true,'ai_chat.protocol':'gemini','ai_chat.api_url':'https://example.invalid/no-model'}
  ])assert.throws(()=>patchSettings(raw,changes,false));
  const result=patchSettings(raw,{'ai_chat.api_url':'http://127.0.0.1:11434/v1/chat/completions','ai_chat.auth':'none'},false);
  assert.equal(parse(result).ai_chat.auth,'none');
});
