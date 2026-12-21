import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { passageKey, type RetrievalIndex } from './retrieval';

type Settings = Record<string, any>;
type Provider = { url: URL; model: string; key: string; minSimilarity: number; identity: string };
const MAX_BYTES = 32 * 1024 * 1024, MAX_ENTRIES = 2000, MAX_DIMENSIONS = 4096;

function provider(settings: Settings): Provider {
  if (settings?.enabled !== true) throw new Error('Enable ai_chat.embeddings first');
  const url = new URL(String(settings.api_url ?? ''));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Invalid embeddings endpoint');
  const model = String(settings.model ?? '').trim();
  if (!model) throw new Error('Embeddings model required');
  const key = String(process.env.NCMDS_EMBEDDINGS_API_KEY || settings.api_key || '').trim();
  if (!key && settings.auth !== 'none') throw new Error('Embeddings API key required');
  const threshold = Number(settings.min_similarity ?? 0.65);
  if (!Number.isFinite(threshold) || threshold < 0.3 || threshold > 1) throw new Error('min_similarity must be between 0.3 and 1');
  return { url, model, key: settings.auth === 'none' ? '' : key, minSimilarity: threshold,
    identity: createHash('sha256').update(JSON.stringify([url.href, model])).digest('hex') };
}
function unitVector(value: unknown): number[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_DIMENSIONS || value.some(v => typeof v !== 'number' || !Number.isFinite(v))) throw new Error('Invalid embedding vector');
  const norm = Math.hypot(...value);
  if (!Number.isFinite(norm) || norm <= 0) throw new Error('Invalid embedding norm');
  return value.map(v => v / norm);
}
async function request(p: Provider, input: string[], timeout: number): Promise<number[][]> {
  const response = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(p.key ? { Authorization: 'Bearer ' + p.key } : {}) },
    body: JSON.stringify({ model: p.model, input }), redirect: 'error', signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error('Embeddings provider returned an error');
  const payload = await response.json() as any;
  if (!Array.isArray(payload?.data) || payload.data.length !== input.length) throw new Error('Invalid embeddings response');
  const rows = [...payload.data].sort((a,b) => a.index - b.index);
  if (rows.some((row,i) => row?.index !== i)) throw new Error('Invalid embedding indexes');
  const vectors = rows.map(row => unitVector(row.embedding));
  if (vectors.some(v => v.length !== vectors[0].length)) throw new Error('Inconsistent embedding dimensions');
  return vectors;
}

type Cache = { schema: 1; provider: string; vectors: Record<string, number[]> };
export async function generateSemanticIndex(index: RetrievalIndex, settings: Settings, filename: string) {
  const p = provider(settings);
  const unique = [...new Map(index.entries.map(entry => [passageKey(entry), entry])).entries()];
  if (!unique.length || unique.length > MAX_ENTRIES) throw new Error('Semantic index requires 1–2000 public passages');
  // Never write through a symlink, including a symlinked config directory.
  if (!fs.lstatSync(path.dirname(filename)).isDirectory() || fs.existsSync(filename) && !fs.lstatSync(filename).isFile()) throw new Error('Unsafe semantic index destination');
  const cache: Cache = { schema: 1, provider: p.identity, vectors: {} };
  let dimensions = 0;
  for (let offset=0; offset<unique.length; offset+=32) {
    const batch = unique.slice(offset,offset+32);
    const vectors = await request(p,batch.map(([,entry])=>[entry.title, entry.heading, entry.text].join('\n')),15000);
    dimensions ||= vectors[0].length;
    if (vectors.some(v=>v.length!==dimensions)) throw new Error('Inconsistent embedding dimensions');
    batch.forEach(([key],i)=>{cache.vectors[key]=vectors[i].map(v=>Math.round(v*1e6)/1e6);});
  }
  const contents=JSON.stringify(cache)+'\n';
  if (Buffer.byteLength(contents)>MAX_BYTES) throw new Error('Semantic index exceeds 32 MB; choose a lower-dimensional model or smaller documentation');
  const temp=filename+'.'+randomUUID()+'.tmp';
  try { fs.writeFileSync(temp,contents,{flag:'wx',mode:0o600}); fs.renameSync(temp,filename); }
  finally { if(fs.existsSync(temp)) fs.unlinkSync(temp); }
  return { passages:unique.length,dimensions };
}

// Cache entries are keyed by current public passage content, so obsolete or
// draft passages are never used even if an old index file remains deployed.
export async function semanticScores(index: RetrievalIndex, question: string, settings: Settings, filename: string): Promise<Map<string,number> | undefined> {
  try {
    const p=provider(settings);
    const stat=fs.lstatSync(filename);
    if (!stat.isFile() || stat.size>MAX_BYTES) return;
    const cache=JSON.parse(fs.readFileSync(filename,'utf8')) as Cache;
    if(cache.schema!==1 || cache.provider!==p.identity || !cache.vectors || typeof cache.vectors!=='object' || Object.keys(cache.vectors).length>MAX_ENTRIES) return;
    const candidates=index.entries.flatMap(entry=>{
      const key=passageKey(entry);
      return Object.hasOwn(cache.vectors,key)?[{key,vector:unitVector(cache.vectors[key])}]:[];
    });
    if(!candidates.length) return;
    const [query]=await request(p,[question],3000);
    if (candidates.some(({vector})=>vector.length!==query.length)) return;
    const scores=new Map<string,number>();
    for(const {key,vector} of candidates){
      const similarity=vector.reduce((sum,value,i)=>sum+value*query[i],0);
      if(similarity>=p.minSimilarity) scores.set(key,similarity);
    }
    return scores;
  } catch { return undefined; } // A provider or cache failure leaves keyword search intact.
}
