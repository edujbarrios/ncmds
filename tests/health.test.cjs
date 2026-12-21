const test = require('node:test');
const assert = require('node:assert/strict');
const { documentationHealth } = require('../dist/src/health.js');
const page = { path:'start', title:'Start', description:true, words:10, references:0, broken:0, images:0, missingAlt:0, orphan:false, invalidMetadata:false };
test('health score uses applicable metrics and never invents measurements', () => {
  assert.equal(documentationHealth([]).score, null);
  const healthy = documentationHealth([page]);
  assert.equal(healthy.score,100);
  assert.equal(healthy.metrics[0].score,null);
  assert.equal(healthy.metrics[3].score,null);
  const unhealthy = documentationHealth([{...page, description:false, references:2, broken:1, images:1,missingAlt:1,orphan:true,words:0}]);
  assert.equal(unhealthy.score,20);
  assert.equal(unhealthy.issues[0].severity,'error');
  assert.equal(unhealthy.issues.length,5);
});
