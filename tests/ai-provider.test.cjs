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

test('streaming adapters yield only visible text and parse split SSE frames', async (t) => {
  const { requestAiStream, readAiDelta } = require('../dist/src/ai-provider.js');
  assert.equal(readAiDelta({...compatible, protocol:'anthropic'}, {type:'content_block_delta', delta:{type:'text_delta',text:'Hi'}}), 'Hi');
  assert.equal(readAiDelta({...compatible, protocol:'openai-responses'}, {type:'response.output_text.delta',delta:'Hi'}), 'Hi');
  assert.equal(readAiDelta({...compatible, protocol:'gemini'}, {candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'Hi'}]}}]}), 'Hi');
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    assert.equal(JSON.parse(init.body).stream, true);
    const encoder = new TextEncoder();
    const body = new ReadableStream({ start(controller) {
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hel'));
      controller.enqueue(encoder.encode('lo"}}]}\n\ndata: [DONE]\n\n'));
      controller.close();
    } });
    return new Response(body, {headers:{'Content-Type':'text/event-stream'}});
  });
  const result = [];
  for await (const delta of requestAiStream(compatible,'first','docs','question')) result.push(delta);
  assert.deepEqual(result, ['Hello']);
});

test('streaming requires a provider completion event and rejects truncated output', async (t) => {
  const { requestAiStream } = require('../dist/src/ai-provider.js');
  const stream = (events) => new Response(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } });
  const consume = async (config) => {
    let answer = '';
    for await (const delta of requestAiStream(config, 'first', 'docs', 'question')) answer += delta;
    return answer;
  };
  const scenarios = [
    [compatible, { choices: [{ delta: { content: 'Hello' } }] }, { choices: [{ finish_reason: 'stop' }] }],
    [{ ...compatible, protocol: 'anthropic' }, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello' } }, { type: 'message_stop' }],
    [{ ...compatible, protocol: 'openai-responses' }, { type: 'response.output_text.delta', delta: 'Hello' }, { type: 'response.completed' }],
    [{ ...compatible, protocol: 'gemini', api_url: 'https://example.test/models/{model}:generateContent' }, { candidates: [{ content: { parts: [{ text: 'Hello' }] } }] }, { candidates: [{ finishReason: 'STOP' }] }]
  ];
  const mocked = t.mock.method(globalThis, 'fetch', async () => stream([]));
  for (const [config, delta, done] of scenarios) {
    mocked.mock.mockImplementation(async () => stream([delta]));
    await assert.rejects(consume(config), /ended before completion/);
    mocked.mock.mockImplementation(async () => stream([delta, done]));
    assert.equal(await consume(config), 'Hello');
  }
  mocked.mock.mockImplementation(async () => stream([{ choices: [{ delta: { content: 'Partial' }, finish_reason: 'length' }] }]));
  await assert.rejects(consume(compatible), /did not complete/);
});
