const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { studioGit } = require('../dist/src/studio-git.js');

test('Studio Git explicitly commits selected files and pushes only the current branch', async () => {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ncmds-git-'));
  const project=path.join(temp,'project'), remote=path.join(temp,'remote.git');
  fs.mkdirSync(project);fs.mkdirSync(path.join(project,'docs'));fs.mkdirSync(path.join(project,'config'));
  const git=(...args)=>execFileSync('git',args,{cwd:project,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  try {
    git('init','-b','docs');git('config','user.email','studio@example.test');git('config','user.name','Studio test');
    fs.writeFileSync(path.join(project,'docs/start.md'),'# Start');
    fs.writeFileSync(path.join(project,'outside.txt'),'outside');
    git('add','.');git('commit','-m','Initial');
    execFileSync('git',['init','--bare',remote],{stdio:'ignore'});git('remote','add','origin',remote);
    fs.writeFileSync(path.join(project,'docs/start.md'),'# Changed');
    fs.writeFileSync(path.join(project,'docs/new.md'),'New');
    fs.writeFileSync(path.join(project,'config/semantic-index.json'),'{}');
    fs.writeFileSync(path.join(project,'config/private.json'),'private');
    fs.writeFileSync(path.join(project,'outside.txt'),'not for Studio');git('add','outside.txt');
    const api=studioGit(fs.realpathSync(project),path.join(fs.realpathSync(project),'docs'));
    const state=await api.status();
    assert.equal(state.available,true);assert.equal(state.branch,'docs');assert.equal(state.origin,true);
    assert.deepEqual(state.changes.map(c=>c.path).sort(),['config/semantic-index.json','docs/new.md','docs/start.md']);
    await assert.rejects(api.commit('docs',['outside.txt'],'Bad'),/Selected changes/);
    await assert.rejects(api.push('docs',false),/confirm/);
    await api.commit('docs',['docs/start.md','docs/new.md','config/semantic-index.json'],'Publish docs');
    assert.deepEqual(git('diff-tree','--no-commit-id','--name-only','-r','HEAD').trim().split('\n').sort(),['config/semantic-index.json','docs/new.md','docs/start.md']);
    assert.match(git('diff','--cached','--name-only'),/outside.txt/);
    await api.push('docs',true);
    assert.equal(git('rev-parse','HEAD').trim(),execFileSync('git',['--git-dir',remote,'rev-parse','refs/heads/docs'],{encoding:'utf8'}).trim());
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
