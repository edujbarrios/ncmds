// Provider adapters run only on the server. URLs, credentials and headers are
// trusted administrator configuration, never supplied by chat clients.
type AIConfig = Record<string, any>;
type Protocol = 'openai-compatible' | 'openai-responses' | 'anthropic' | 'gemini';
type Auth = 'bearer' | 'api-key' | 'x-api-key' | 'x-goog-api-key' | 'none';

function protocol(config: AIConfig): Protocol {
  const value = config.protocol ?? 'openai-compatible';
  if (!['openai-compatible', 'openai-responses', 'anthropic', 'gemini'].includes(value)) throw new Error('Unsupported ai_chat.protocol');
  return value;
}

function auth(config: AIConfig): Auth {
  const p = protocol(config);
  const value = config.auth ?? (p === 'anthropic' ? 'x-api-key' : p === 'gemini' ? 'x-goog-api-key' : 'bearer');
  if (!['bearer', 'api-key', 'x-api-key', 'x-goog-api-key', 'none'].includes(value)) throw new Error('Unsupported ai_chat.auth');
  return value;
}

function endpoint(raw: string): URL {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) throw new Error('Invalid AI endpoint');
  return url;
}

export function resolveAiCredentials(config: AIConfig, env: NodeJS.ProcessEnv = process.env): AIConfig {
  const result = { ...config };
  if (env.NCMDS_AI_API_KEY) result.api_key = env.NCMDS_AI_API_KEY;
  else if (env.LLM7_API_KEY) {
    // Preserve the legacy override only for LLM7; never forward its key elsewhere.
    try {
      if (endpoint(String(config.api_url)).hostname === 'api.llm7.io') result.api_key = env.LLM7_API_KEY;
    } catch { /* configuration is checked separately */ }
  }
  return result;
}

export function allowedAiModels(config: AIConfig): string[] {
  const model = String(config.model ?? 'gpt-4o-mini').trim();
  const extra = Array.isArray(config.allowed_models) ? config.allowed_models.filter((m: unknown): m is string => typeof m === 'string' && Boolean(m.trim())).map((m: string) => m.trim()) : [];
  return [...new Set([model, ...extra].filter(Boolean))];
}

function chatUrl(config: AIConfig, model: string): URL {
  const raw = String(config.api_url ?? '');
  if (protocol(config) === 'gemini' && !raw.includes('{model}')) throw new Error('Gemini api_url must contain {model}');
  return endpoint(raw.replaceAll('{model}', encodeURIComponent(protocol(config) === 'gemini' ? model.replace(/^models\//, '') : model)));
}

function headers(config: AIConfig): Headers {
  const result = new Headers(config.headers ?? {});
  const p = protocol(config);
  const mode = auth(config);
  const key = String(config.api_key ?? '').trim();
  result.set('Content-Type', 'application/json');
  if (p === 'anthropic' && !result.has('anthropic-version')) result.set('anthropic-version', '2023-06-01');
  if (mode !== 'none') {
    if (!key) throw new Error('AI API key not configured');
    if (mode === 'bearer') result.set('Authorization', 'Bearer ' + key);
    else result.set(mode, key);
  }
  return result;
}

export function aiConfigured(config: AIConfig): boolean {
  try {
    const model = allowedAiModels(config)[0];
    if (!model) return false;
    chatUrl(config, model);
    headers(config);
    return true;
  } catch { return false; }
}

export function buildAiRequest(config: AIConfig, model: string, context: string, question: string) {
  if (!allowedAiModels(config).includes(model)) throw new Error('Model is not allowed');
  const p = protocol(config);
  const behavior = config.behavior ?? {};
  const system = String(behavior.system_prompt ?? 'You are a helpful documentation assistant.');
  const prompt = 'Page content:\n' + context + '\n\nQuestion:\n' + question;
  const maxTokens = Number(behavior.max_tokens ?? 1000);
  const temperature = behavior.temperature === null ? {} : { temperature: Number(behavior.temperature ?? 0.7) };
  const messages = [{ role: 'system', content: system }, { role: 'user', content: prompt }];
  let body: Record<string, unknown>;
  switch (p) {
    case 'anthropic':
      body = { model, system, messages: [messages[1]], max_tokens: maxTokens, ...temperature };
      break;
    case 'gemini':
      body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: maxTokens, ...temperature } };
      break;
    case 'openai-responses':
      body = { model, instructions: system, input: prompt, max_output_tokens: maxTokens, ...temperature, store: false };
      break;
    default:
      body = { model, messages, [behavior.token_parameter === 'max_completion_tokens' ? 'max_completion_tokens' : 'max_tokens']: maxTokens, ...temperature };
  }
  return { url: chatUrl(config, model), headers: headers(config), body };
}

export function readAiAnswer(config: AIConfig, payload: any): string {
  let answer: unknown;
  switch (protocol(config)) {
    case 'anthropic':
      answer = Array.isArray(payload?.content) ? payload.content.filter((part: any) => part?.type === 'text' && typeof part.text === 'string').map((part: any) => part.text).join('\n') : '';
      break;
    case 'gemini':
      answer = Array.isArray(payload?.candidates?.[0]?.content?.parts) ? payload.candidates[0].content.parts.filter((part: any) => !part?.thought && typeof part?.text === 'string').map((part: any) => part.text).join('\n') : '';
      break;
    case 'openai-responses':
      answer = Array.isArray(payload?.output) ? payload.output.filter((item: any) => item?.type === 'message' && Array.isArray(item.content)).flatMap((item: any) => item.content).filter((part: any) => part?.type === 'output_text' && typeof part.text === 'string').map((part: any) => part.text).join('\n') : '';
      break;
    default:
      answer = payload?.choices?.[0]?.message?.content;
  }
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('Invalid AI response format');
  return answer;
}

export async function requestAiAnswer(config: AIConfig, model: string, context: string, question: string): Promise<string> {
  const request = buildAiRequest(config, model, context, question);
  const response = await fetch(request.url, {
    method: 'POST', headers: request.headers, body: JSON.stringify(request.body),
    signal: AbortSignal.timeout(8000), redirect: 'error'
  });
  if (!response.ok) throw new Error('AI provider returned an error');
  return readAiAnswer(config, await response.json());
}

export async function listAiModels(config: AIConfig) {
  const allowed = allowedAiModels(config);
  const fallback = allowed.map(id => ({ id, name: id }));
  // Native providers have different discovery APIs. The explicit allowlist
  // is authoritative and also works for gateways without model discovery.
  if (protocol(config) !== 'openai-compatible' || config.models_url === false) return { models: fallback, success: true };
  try {
    const url = chatUrl(config, allowed[0]);
    if (typeof config.models_url === 'string' && config.models_url.trim()) {
      const explicit = endpoint(config.models_url);
      // Prevent accidental cross-origin credential forwarding.
      if (explicit.origin !== url.origin) throw new Error('models_url must share the chat API origin');
      url.href = explicit.href;
    } else {
      if (!/\/chat\/completions\/?$/.test(url.pathname)) return { models: fallback, success: true };
      url.pathname = url.pathname.replace(/\/chat\/completions\/?$/, '/models');
    }
    const response = await fetch(url, { headers: headers(config), signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) throw new Error('Model discovery failed');
    const payload = await response.json() as any;
    const models = Array.isArray(payload.data) ? payload.data.filter((m: any) => allowed.includes(m?.id)).map((m: any) => ({ id: m.id, name: m.id })) : [];
    return { models: models.length ? models : fallback, success: true };
  } catch { return { models: fallback, success: true, fallback: true }; }
}
