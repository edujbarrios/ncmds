import type MarkdownIt from 'markdown-it';
type Token = ReturnType<MarkdownIt['parse']>[number];
type Rewrite = (href: string, image: boolean) => string;

export function qmdDocumentId(doc: string): string {
  return 'doc-' + Buffer.from(doc, 'utf8').toString('hex');
}
export function qmdHeadingId(doc: string, id: string): string {
  return qmdDocumentId(doc) + '-' + Buffer.from(id, 'utf8').toString('hex');
}

// Preserve code blocks and inline code. Rewrite standard inline links and reference
// definitions without reserializing the whole Markdown document.
export function rewriteQmd(content: string, tokens: Token[], doc: string, rewrite: Rewrite): string {
  const lines = content.split(/\r?\n/);
  const protectedLines = new Set<number>();
  const headings = new Map<number, { end: number; level: number; id: string; title: string }>();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token.map) continue;
    const [start, end] = token.map;
    if (['fence', 'code_block', 'html_block'].includes(token.type)) {
      for (let j = start; j < end; j++) protectedLines.add(j);
    }
    if (token.type === 'heading_open') {
      const id = token.attrGet('id');
      const title = tokens[i + 1]?.content;
      if (id && title) headings.set(start, { end, level: Math.min(6, Number(token.tag.slice(1)) + 1), id, title });
    }
  }
  const destination = /(!?\[[^\]\n]*\]\()(<[^>\n]+>|[^\s()]+)(?=[\s)])/g;
  const definition = /^(\s{0,3}\[[^\]]+\]:\s*)(<[^>\n]+>|[^\s]+)(?=\s|$)/;
  function replaceDestination(prefix: string, value: string, image: boolean): string {
    const raw = value.startsWith('<') ? value.slice(1, -1) : value;
    const updated = rewrite(raw, image);
    return prefix + (updated === raw ? value : updated);
  }
  function rewriteLine(line: string): string {
    // Match complete inline code spans first so examples containing Markdown remain untouched.
    return line.split(/(\x60+.*?\x60+)/g).map((part, i) => {
      if (i % 2) return part;
      return part.replace(destination, (_whole, prefix: string, value: string) => replaceDestination(prefix, value, prefix.startsWith('!')))
        .replace(definition, (_whole, prefix: string, value: string) => replaceDestination(prefix, value, false));
    }).join('');
  }
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (protectedLines.has(i)) { out.push(lines[i]); continue; }
    const heading = headings.get(i);
    if (heading) {
      out.push('#'.repeat(heading.level) + ' ' + rewriteLine(heading.title) + ' {#' + qmdHeadingId(doc, heading.id) + '}');
      i = heading.end - 1;
    } else out.push(rewriteLine(lines[i]));
  }
  return out.join('\n').trimEnd();
}
