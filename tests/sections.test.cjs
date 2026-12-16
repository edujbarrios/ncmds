const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const yaml = require('js-yaml');
const { siteDefaults } = require('../dist/src/config-defaults.js');
test('section defaults preserve all existing features', () => {
  const config = siteDefaults({}, true);
  assert.equal(Object.keys(config.sections).length, 18);
  assert.ok(Object.values(config.sections).every(value => value === true));
});
test('YAML controls visible sections, labels and optional public endpoints', async () => {
  const root = path.resolve(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-sections-'));
  const cwd = process.cwd();
  fs.mkdirSync(path.join(tmp,'docs'));
  fs.mkdirSync(path.join(tmp,'config'));
  fs.cpSync(path.join(root,'templates'),path.join(tmp,'templates'),{recursive:true});
  fs.writeFileSync(path.join(tmp,'docs/01-index.md'),'# Welcome\n\n## Setup\n\nExample.');
  fs.writeFileSync(path.join(tmp,'config/config.yaml'),yaml.dump({site_name:'Example',hero:{enabled:false},sections:Object.fromEntries(Object.keys(siteDefaults({},true).sections).map(k=>[k,false])),ui_text:{docs_label:'Manual',error_404_heading:'Missing page',error_404_message:'Custom error'}}));
  let server;
  try {
    process.chdir(tmp);
    server = require('../dist/src/app.js').default.listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    const origin='http://127.0.0.1:'+server.address().port;
    const html=await (await fetch(origin+'/docs/01-index')).text();
    assert.match(html,/class="main-content sidebar-hidden toc-hidden"/);
    assert.match(html,/data-heading-links="false" data-code-tools="false" data-image-viewer="false"/);
    assert.match(html,/<h1[^>]*>Welcome<\/h1>/);
    for(const marker of ['id="sidebar"','id="page-toc"','id="searchInput"','id="readerPreferences"','class="site-footer"','class="doc-meta"','class="doc-breadcrumbs"','id="readingMode"','id="sharePage"']) assert.ok(!html.includes(marker),marker);
    assert.equal((await fetch(origin+'/api/search?q=Setup')).status,404);
    assert.equal((await fetch(origin+'/api/insights')).status,404);
    const error=await fetch(origin+'/insights');
    assert.equal(error.status,404);
    assert.match(await error.text(),/Missing page/);
    const home=await (await fetch(origin+'/')).text();
    assert.match(home,/href="\/docs">Manual<\/a>/);
    assert.match(home,/<h1>Example<\/h1>/);
  } finally { if(server){server.closeAllConnections();await new Promise(r=>server.close(r));} process.chdir(cwd);fs.rmSync(tmp,{recursive:true,force:true});}
});
