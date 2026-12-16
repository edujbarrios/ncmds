const test = require('node:test');
const assert = require('node:assert/strict');
const MarkdownIt = require('markdown-it');
const { markdownCallouts } = require('../dist/src/callouts.js');

test('five GitHub-style alerts render without raw HTML', () => {
  const md = new MarkdownIt({ html: false }).use(markdownCallouts);
  for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
    const html = md.render('> [!' + kind + ']\n> **Body** and [link](guide.md)\n>\n> - One\n> - Two');
    assert.match(html, new RegExp('class="md-callout md-callout-' + kind.toLowerCase() + '"'));
    assert.match(html, /class="md-callout-title"/);
    assert.match(html, /<strong>Body<\/strong>/);
    assert.match(html, /href="guide.md"/);
    assert.match(html, /<li>One<\/li>/);
    assert.doesNotMatch(html, /\[!/);
  }
  assert.match(md.render('> [!WARNING]\n> <script>alert(1)</script>'), /&lt;script&gt;/);
  assert.doesNotMatch(md.render('> Ordinary quote'), /md-callout/);
  assert.doesNotMatch(md.render('> [!NOTE] inline text'), /md-callout/);
  assert.doesNotMatch(md.render('> [!UNKNOWN]\n> text'), /md-callout/);
  assert.doesNotMatch(md.render('~~~md\n> [!TIP]\n~~~'), /md-callout/);
  assert.match(md.render('> [!NOTE]\n>\n> > [!TIP]\n> > Nested'), /md-callout-tip/);
});
