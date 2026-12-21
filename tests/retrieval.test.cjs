const test = require('node:test');
const assert = require('node:assert/strict');
const { buildRetrievalIndex, retrieve, validatedHistory } = require('../dist/src/retrieval.js');

test('whole-site retrieval ranks relevant sections, handles accents and provides bounded numbered citations', () => {
  const index = buildRetrievalIndex([
    {path:'start', title:'Start', heading:'Welcome', url:'/docs/start#welcome', text:'Install the engine'},
    {path:'api/auth', title:'API', heading:'Autenticación', url:'/docs/api/auth#autenticación', text:'Autenticación mediante tokens de acceso.'},
    {path:'config', title:'Config', heading:'Port', url:'/docs/config#port', text:'Configure the server port.'}
  ]);
  const result = retrieve(index, 'autenticacion tokens', 'start');
  assert.equal(result.sources[0].url, '/docs/api/auth#autenticación');
  assert.equal(result.sources[0].id, 1);
  assert.match(result.context, /\[1\] API/);
  assert.equal(retrieve(index,'unrelatedxyz').sources.length, 0);
  assert.equal(retrieve(index,'summarize this page','start').sources[0].url, '/docs/start#welcome');
  assert.equal(retrieve(index,'tokens','start','',250).context.length <= 250, true);
  assert.equal(retrieve(index,'what about that','start','autenticacion tokens').sources[0].url, '/docs/api/auth#autenticación');
  assert.deepEqual(validatedHistory([{role:'system',content:'bad'},{role:'user',content:'good'}]), [{role:'user',content:'good'}]);
});
