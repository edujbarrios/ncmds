const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readRedirects, retargetRedirects } = require('../dist/src/redirects.js');

test('consecutive document renames preserve original aliases and never create cycles', () => {
  const first = retargetRedirects(new Map(), 'guides/01-old', 'guides/02-new', ['guides/old']);
  const second = retargetRedirects(first, 'guides/02-new', 'guides/03-next');
  assert.equal(second.get('guides/01-old'), 'guides/03-next');
  assert.equal(second.get('guides/old'), 'guides/03-next');
  assert.equal(second.get('guides/02-new'), 'guides/03-next');
  const back = retargetRedirects(second, 'guides/03-next', 'guides/01-old');
  assert.equal(back.has('guides/01-old'), false);
  assert.equal(back.get('guides/02-new'), 'guides/01-old');
  assert.throws(() => retargetRedirects(new Map(), '../bad', 'safe'));
});

test('redirect metadata rejects traversal and invalid targets', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-redirects-'));
  const file = path.join(temp, 'redirects.json');
  try {
    assert.equal(readRedirects(file).size, 0);
    fs.writeFileSync(file, JSON.stringify({'old/page':'new/page'}));
    assert.equal(readRedirects(file).get('old/page'), 'new/page');
    fs.writeFileSync(file, JSON.stringify({'../bad':'new/page'}));
    assert.throws(() => readRedirects(file), /Invalid document redirect/);
    fs.writeFileSync(file, JSON.stringify({'old/page':['new/page']}));
    assert.throws(() => readRedirects(file), /Invalid document redirect/);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
