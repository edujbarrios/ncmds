const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAiRequest, readAiAnswer, aiConfigured, resolveAiCredentials, listAiModels, requestAiAnswer } = require('../dist/src/ai-provider.js');

const compatible = { api_url: 'https://example.test/v1/chat/completions', api_key: 'secret', model: 'first', allowed_models: ['second'], behavior: { max_tokens: 123, temperature: 0.2 } };

test('OpenAI-compatible APIs, custom auth and optional model parameters', () => {
  const result = buildAiRequest(compatible, 'second', 'documentation', 'question');
  assert.equal(result.headers.get('authorization'), 'Bearer secret');
  assert.equal(result.body.model, 'second');
  assert.equal(result.body.max_tokens, 123);
  assert.match(result.body.messages[1].content, /documentation/);
  assert.equal(readAiAnswer(compatible, { choices: [{ message: { content: 'answer' } }] }), 'answer');
  assert.throws(() => buildAiRequest(compatible, 'not-allowed', '', ''));
  const azure = buildAiRequest({ ...compatible, auth: 'api-key', headers: { 'X-Custom': 'value' }, behavior: { temperature: null, token_parameter: 'max_completion_tokens' } }, 'first', '', '');
  assert.equal(azure.headers.get('api-key'), 'secret');
  assert.equal(azure.headers.get('authorization'), null);
  assert.equal(azure.headers.get('x-custom'), 'value');
  assert.equal(azure.body.max_completion_tokens, 1000);
  assert.equal('temperature' in azure.body, false);
});

test('native Anthropic, Gemini and OpenAI Responses adapters', () => {
  const anthropic = { ...compatible, protocol: 'anthropic', api_url: 'https://api.anthropic.com/v1/messages' };
  const a = buildAiRequest(anthropic, 'first', 'docs', 'question');
  assert.equal(a.headers.get('x-api-key'), 'secret');
  assert.equal(a.headers.get('anthropic-version'), '2023-06-01');
  assert.equal(a.body.messages.length, 1);
  assert.equal(a.body.max_tokens, 123);
  assert.equal(readAiAnswer(anthropic, { content: [{ type: 'text', text: 'answer' }] }), 'answer');
  const gemini = { ...compatible, protocol: 'gemini', api_url: 'https://example.test/v1beta/models/{model}:generateContent' };
  const g = buildAiRequest(gemini, 'second', 'docs', 'question');
  assert.equal(g.url.href, 'https://example.test/v1beta/models/second:generateContent');
  assert.equal(g.headers.get('x-goog-api-key'), 'secret');
  assert.equal(g.body.generationConfig.maxOutputTokens, 123);
  assert.equal(readAiAnswer(gemini, { candidates: [{ content: { parts: [{ thought: true, text: 'private' }, { text: 'answer' }] } }] }), 'answer');
  const responses = { ...compatible, protocol: 'openai-responses', api_url: 'https://api.openai.com/v1/responses' };
  const r = buildAiRequest(responses, 'first', 'docs', 'question');
  assert.equal(r.body.max_output_tokens, 123);
  assert.equal(r.body.store, false);
  assert.equal(readAiAnswer(responses, { output: [{ type: 'message', content: [{ type: 'output_text', text: 'answer' }] }] }), 'answer');
  assert.throws(() => readAiAnswer(responses, {}));
});

test('keyless local providers and scoped legacy credentials', () => {
  const local = { ...compatible, api_url: 'http://127.0.0.1:11434/v1/chat/completions', api_key: '', auth: 'none' };
  assert.equal(aiConfigured(local), true);
  assert.equal(buildAiRequest(local, 'first', '', '').headers.get('authorization'), null);
  assert.equal(aiConfigured({ ...local, auth: 'bearer' }), false);
  assert.equal(aiConfigured({ ...local, protocol: 'unknown' }), false);
  assert.equal(aiConfigured({ ...local, api_url: 'file:///etc/passwd' }), false);
  assert.equal(resolveAiCredentials(compatible, { LLM7_API_KEY: 'legacy' }).api_key, 'secret');
  assert.equal(resolveAiCredentials({ ...compatible, api_url: 'https://api.llm7.io/v1/chat/completions' }, { LLM7_API_KEY: 'legacy' }).api_key, 'legacy');
  assert.equal(resolveAiCredentials(compatible, { NCMDS_AI_API_KEY: 'generic', LLM7_API_KEY: 'legacy' }).api_key, 'generic');
});

test('model discovery stays on origin and filters to the allowlist', async (t) => {
  const mocked = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, 'https://example.test/v1/models');
    assert.equal(init.redirect, 'error');
    return Response.json({ data: [{ id: 'second' }, { id: 'unapproved' }] });
  });
  assert.deepEqual((await listAiModels(compatible)).models, [{ id: 'second', name: 'second' }]);
  assert.equal(mocked.mock.callCount(), 1);
  const fallback = await listAiModels({ ...compatible, models_url: 'https://other.test/models' });
  assert.equal(fallback.fallback, true);
  assert.equal(mocked.mock.callCount(), 1);
  assert.equal((await listAiModels({ ...compatible, models_url: false })).models.length, 2);
  assert.equal(mocked.mock.callCount(), 1);
});

test('request transport parses native answers and rejects upstream errors', async (t) => {
  const config = { ...compatible, protocol: 'anthropic', api_url: 'https://example.test/v1/messages' };
  const mocked = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, config.api_url);
    assert.equal(init.headers.get('x-api-key'), 'secret');
    assert.equal(init.redirect, 'error');
    assert.equal(JSON.parse(init.body).model, 'first');
    return Response.json({ content: [{ type: 'text', text: 'answer' }] });
  });
  assert.equal(await requestAiAnswer(config, 'first', 'docs', 'question'), 'answer');
  mocked.mock.mockImplementation(async () => new Response('', { status: 429 }));
  await assert.rejects(requestAiAnswer(config, 'first', 'docs', 'question'), /provider returned an error/);
});
