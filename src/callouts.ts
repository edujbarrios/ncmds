import type MarkdownIt from 'markdown-it';

const labels: Record<string, string> = {
  note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution'
};

// Support GitHub-style alerts while keeping the Markdown-it token tree intact.
// No raw HTML from Markdown authors is enabled by this plugin.
export function markdownCallouts(md: MarkdownIt): void {
  md.core.ruler.before('inline', 'ncmds-callouts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i + 2 < tokens.length; i++) {
      const quote = tokens[i];
      const paragraph = tokens[i + 1];
      const inline = tokens[i + 2];
      if (quote.type !== 'blockquote_open' || paragraph.type !== 'paragraph_open' || inline.type !== 'inline') continue;
      const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\r?\n|$)/.exec(inline.content);
      if (!match) continue;
      const kind = match[1].toLowerCase();
      quote.attrJoin('class', 'md-callout md-callout-' + kind);
      quote.meta = { ...quote.meta, ncmdsCallout: kind };
      inline.content = inline.content.slice(match[0].length);
    }
  });
  const original = md.renderer.rules.blockquote_open;
  md.renderer.rules.blockquote_open = (tokens, index, options, env, self) => {
    const opening = original ? original(tokens, index, options, env, self) : self.renderToken(tokens, index, options);
    const kind = tokens[index].meta?.ncmdsCallout;
    return typeof kind === 'string' && Object.hasOwn(labels, kind)
      ? opening + '<p class="md-callout-title">' + labels[kind] + '</p>\n'
      : opening;
  };
}
