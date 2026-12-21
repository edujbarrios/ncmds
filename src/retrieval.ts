import { createHash } from 'node:crypto';
// Dependency-free, language-tolerant BM25 retrieval for public documentation.
export type Section = { path: string; title: string; heading: string; url: string; text: string };
export type Source = { id: number; title: string; heading: string; url: string; excerpt: string };
type Indexed = Section & { terms: Map<string, number>; length: number };
const stop = new Set('a an the and or of to in is it for from with on how what why when where can i my this that please about please tell me explain de la el los las un una y o en para por con que qué como cómo es se mi me del al esto esta'.split(' '));
function normalize(value: string) { return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(); }
const generic = new Set('configure configuration setup use using install installation work works example information configurar configuracion usar instalar ejemplo informacion'.split(' '));
function tokens(value: string) { return (normalize(value).match(/[\p{L}\p{N}_]+/gu) ?? []).filter(term => term.length > 1 && !stop.has(term)); }

export function buildRetrievalIndex(sections: Section[]) {
  const entries: Indexed[] = [];
  const frequencies = new Map<string, number>();
  for (const section of sections) {
    // Limit individual passages, with a small overlap for adjacent paragraphs.
    for (let offset = 0; offset < section.text.length || (offset === 0 && section.heading); offset += 1400) {
      const text = section.text.slice(offset, offset + 1600);
      if (!text.trim() && !section.heading) continue;
      const terms = new Map<string, number>();
      const words = tokens(section.title + ' ' + section.heading + ' ' + section.heading + ' ' + text);
      for (const term of words) terms.set(term, (terms.get(term) ?? 0) + 1);
      for (const term of terms.keys()) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
      entries.push({ ...section, text, terms, length: Math.max(1, words.length) });
      if (offset + 1600 >= section.text.length) break;
    }
  }
  const average = entries.reduce((sum, item) => sum + item.length, 0) / Math.max(1, entries.length);
  return { entries, frequencies, average };
}
export type RetrievalIndex = ReturnType<typeof buildRetrievalIndex>;

export function passageKey(entry: Section) {
  return createHash('sha256').update(JSON.stringify([entry.path,entry.url,entry.title,entry.heading,entry.text])).digest('hex');
}

export function retrieve(index: RetrievalIndex, question: string, pagePath = '', previousQuestion = '', maxChars = 8000, maxSources = 5, semantic?: Map<string,number>) {
  const primary = new Set(tokens(question));
  const history = new Set(tokens(previousQuestion));
  const terms = new Set([...primary, ...history]);
  const specific = [...primary].filter(term => !generic.has(term));
  const evidence = specific.length ? specific : [...primary];
  // Require actual query evidence, not merely a generic verb or a previous topic.
  const requiredMatches = Math.max(1, Math.ceil(evidence.length / 2));
  const pageIntent = /\b(summari[sz]e|summary|this page|this document|resumen|resume|esta página|este documento)\b/i.test(question);
  const ranked = index.entries.map(entry => {
    const onPage = Boolean(pagePath) && entry.path === pagePath;
    const matched = evidence.filter(term => entry.terms.has(term)).length;
    const historyMatch = evidence.length === 0 && [...history].some(term => entry.terms.has(term));
    const similarity = semantic?.get(passageKey(entry)) ?? 0;
    if (pageIntent && pagePath ? !onPage : matched < requiredMatches && !historyMatch && similarity === 0) return { entry, score: 0 };
    let score = similarity * 3;
    for (const term of terms) {
      const tf = entry.terms.get(term) ?? 0;
      if (!tf) continue;
      const df = index.frequencies.get(term) ?? 0;
      const idf = Math.log(1 + (index.entries.length - df + 0.5) / (df + 0.5));
      score += (primary.has(term) ? 1 : 0.3) * idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * entry.length / Math.max(1, index.average)));
    }
    if (entry.path === pagePath && (score > 0 || pageIntent)) score += pageIntent ? 5 : 0.15;
    return { entry, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.entry.url.localeCompare(b.entry.url));

  const sources: Source[] = [];
  const context: string[] = [];
  let remaining = Math.max(0, Math.min(32000, maxChars));
  for (const { entry } of ranked) {
    if (sources.length >= maxSources || remaining < 200) break;
    const existing = sources.find(source => source.url === entry.url);
    const id = existing?.id ?? sources.length + 1;
    const label = '[' + id + '] ' + entry.title + ' — ' + entry.heading + '\n';
    const text = entry.text.slice(0, Math.max(0, remaining - label.length - 2));
    if (!text.trim()) continue;
    if (!existing) sources.push({ id, title: entry.title, heading: entry.heading, url: entry.url, excerpt: text.replace(/\s+/g, ' ').slice(0, 180) });
    context.push(label + text);
    remaining -= label.length + text.length + 2;
  }
  return { sources, context: context.join('\n\n') };
}

export function validatedHistory(value: unknown): { role: 'user' | 'assistant'; content: string }[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-6).flatMap(message => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string'
    ? [{ role: message.role as 'user' | 'assistant', content: message.content.slice(0, 1000) }] : []);
}
