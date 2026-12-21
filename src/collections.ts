export type Collection = { id: string; version: string; language: string; path: string; label: string; ui_text: Record<string,string> };

export function parseCollections(value: unknown): { items: Collection[]; defaultId: string } {
  if (value === undefined || value === null) return { items: [], defaultId: '' };
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('documentation must be a mapping');
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.collections) || !input.collections.length || input.collections.length > 100) throw new Error('documentation.collections must contain 1–100 collections');
  const items: Collection[] = [];
  for (const raw of input.collections) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid collection');
    const {id,version,language,path,label,ui_text} = raw;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(id) || typeof version !== 'string' || !version.trim() || typeof language !== 'string' || typeof path !== 'string' || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path)) throw new Error('Invalid collection id, version, language or document folder');
    let locale: string;
    try { locale = Intl.getCanonicalLocales(language)[0]; } catch { throw new Error('Invalid collection language'); }
    if (!locale) throw new Error('Invalid collection language');
    if (items.some(c => c.id === id || c.path === path || c.path.startsWith(path+'/') || path.startsWith(c.path+'/') || (c.version === version && c.language === locale))) throw new Error('Collection ids, version/language pairs and document folders must be unique and non-overlapping');
    if (ui_text !== undefined && (!ui_text || typeof ui_text !== 'object' || Array.isArray(ui_text) || Object.values(ui_text).some(v => typeof v !== 'string'))) throw new Error('Collection ui_text must be a mapping of strings');
    items.push({id,version,language:locale,path,label:typeof label === 'string' && label.trim() ? label : version + ' · ' + locale,ui_text:Object.fromEntries(Object.entries(ui_text ?? {}).filter(([key])=>!['__proto__','constructor','prototype'].includes(key))) as Record<string,string>});
  }
  const defaultId = input.default_collection ?? items[0].id;
  if (typeof defaultId !== 'string' || !items.some(c=>c.id===defaultId)) throw new Error('documentation.default_collection must refer to a configured collection');
  return { items, defaultId };
}
export function collectionFor(items: Collection[], docPath: string) {
  return items.find(item=>docPath.startsWith(item.path+'/'));
}
export function collectionLinks(items: Collection[], paths: string[], active: string) {
  const current = collectionFor(items, active);
  const relative = current ? active.slice(current.path.length+1) : '';
  return items.flatMap(item => {
    const target = relative && paths.includes(item.path+'/'+relative) ? item.path+'/'+relative : paths.find(doc=>doc.startsWith(item.path+'/'));
    return target ? [{...item, target, exact: Boolean(relative && target===item.path+'/'+relative), active:item.id===current?.id}] : [];
  });
}
