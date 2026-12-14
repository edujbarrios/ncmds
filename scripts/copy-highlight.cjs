const fs = require('node:fs');
const path = require('node:path');
const root = path.dirname(path.dirname(require.resolve('highlight.js')));
const out = path.resolve(__dirname, '../static/vendor/highlight');
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(path.join(root, 'styles'))) {
  if (name.endsWith('.min.css')) fs.copyFileSync(path.join(root, 'styles', name), path.join(out, name));
}
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(out, 'LICENSE'));
