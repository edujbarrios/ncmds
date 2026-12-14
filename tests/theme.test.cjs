const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveTheme } = require('../dist/src/theme.js');

test('theme presets supply both complete palettes and preserve explicit overrides', () => {
  for (const preset of ['navy', 'teal', 'violet', 'slate']) {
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
