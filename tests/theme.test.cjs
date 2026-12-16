const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveTheme } = require('../dist/src/theme.js');

test('theme presets supply both complete palettes and preserve explicit overrides', () => {
  for (const preset of ['navy', 'teal', 'violet', 'slate', 'contrast']) {
    const theme = resolveTheme({ preset, default: 'light', toggle_enabled: true });
    assert.equal(theme.default, 'light');
    assert.equal(theme.toggle_enabled, true);
    for (const mode of ['dark', 'light']) {
      assert.equal(Object.keys(theme[mode]).length, 14);
      for (const value of Object.values(theme[mode])) assert.match(value, /^#[0-9a-f]{6}$/i);
    }
  }
  assert.equal(resolveTheme({ preset: 'navy', dark: { background_color: '#112233' } }).dark.background_color, '#112233');
  assert.equal(resolveTheme({}).preset, 'teal');
  assert.throws(() => resolveTheme({ preset: 'missing' }), /Unknown theme.preset/);
  assert.throws(() => resolveTheme({ dark: { primary_color: 'not-a-color' } }), /hex color/);
});

test('reader high contrast palette meets 7:1 for core text and links', () => {
  const lum = hex => { const rgb = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; };
  const ratio = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const theme = resolveTheme({ preset: 'contrast' });
  for (const mode of ['light','dark']) {
    const p = theme[mode];
    for (const bg of ['background_color','surface_color','code_background']) for (const fg of ['text_color','text_secondary','link_color']) assert.ok(ratio(p[fg],p[bg]) >= 7, mode+' '+fg+' '+bg);
    assert.ok(ratio(p.button_text,p.button_color)>=7);
  }
});
