/** Deterministic, explainable documentation checks (not a WCAG or SEO certification). */
export type PageHealthInput = {
  path: string; title: string; description: boolean; words: number;
  references: number; broken: number; images: number; missingAlt: number;
  orphan: boolean; invalidMetadata: boolean;
};

export function documentationHealth(pages: PageHealthInput[]) {
  const count = pages.length;
  const totals = pages.reduce((sum, page) => ({
    references: sum.references + page.references,
    broken: sum.broken + page.broken,
    images: sum.images + page.images,
    missingAlt: sum.missingAlt + page.missingAlt,
    descriptions: sum.descriptions + Number(page.description && !page.invalidMetadata),
    orphans: sum.orphans + Number(page.orphan),
    empty: sum.empty + Number(page.words === 0)
  }), { references: 0, broken: 0, images: 0, missingAlt: 0, descriptions: 0, orphans: 0, empty: 0 });
  const percent = (passed: number, total: number) => total ? Math.round(100 * Math.max(0, Math.min(1, passed / total))) : null;
  const metrics = [
    { id: 'links', label: 'Local references', score: percent(totals.references - totals.broken, totals.references), weight: 40, passed: totals.references - totals.broken, total: totals.references },
    { id: 'discoverability', label: 'Discoverability', score: percent(count - totals.orphans, count), weight: 25, passed: count - totals.orphans, total: count },
    { id: 'metadata', label: 'Page descriptions', score: percent(totals.descriptions, count), weight: 15, passed: totals.descriptions, total: count },
    { id: 'images', label: 'Image alternative text', score: percent(totals.images - totals.missingAlt, totals.images), weight: 10, passed: totals.images - totals.missingAlt, total: totals.images },
    { id: 'content', label: 'Non-empty pages', score: percent(count - totals.empty, count), weight: 10, passed: count - totals.empty, total: count }
  ];
  const measured = metrics.filter(m => m.score !== null);
  const weight = measured.reduce((sum,m) => sum + m.weight, 0);
  const score = weight ? Math.round(measured.reduce((sum, m) => sum + (m.score ?? 0) * m.weight, 0) / weight) : null;
  const issues = pages.flatMap(page => {
    const actions = [
      ...(page.broken ? [{ severity: 'error', text: 'Fix ' + page.broken + ' broken local reference(s).' }] : []),
      ...(page.invalidMetadata ? [{ severity: 'error', text: 'Fix invalid Markdown frontmatter.' }] : []),
      ...(page.orphan ? [{ severity: 'warning', text: 'Link to this page from another document.' }] : []),
      ...(!page.description ? [{ severity: 'warning', text: 'Add a frontmatter description.' }] : []),
      ...(page.missingAlt ? [{ severity: 'warning', text: 'Review ' + page.missingAlt + ' image(s) with empty alternative text (decorative images may be intentional).' }] : []),
      ...(page.words === 0 ? [{ severity: 'warning', text: 'Add readable content.' }] : [])
    ];
    return actions.map(action => ({ path: page.path, title: page.title, ...action }));
  }).sort((a,b) => Number(b.severity === 'error') - Number(a.severity === 'error') || a.path.localeCompare(b.path));
  return { score, metrics, issues, pages: count };
}
