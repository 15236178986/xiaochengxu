const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../cloudfunctions');

test('admin lesson mutations pass the selected mode into the transaction layer', () => {
  const source = fs.readFileSync(path.join(root, 'admin/index.js'), 'utf8');
  assert.match(source, /lessonFlow\.review\([\s\S]*nowIso, dataMode\)/);
  assert.match(source, /lessonFlow\.recall\([\s\S]*nowIso, dataMode\)/);
  assert.match(source, /lessonFlow\.voidLesson\([\s\S]*event\.restoreFormalCredit, dataMode\)/);
  assert.match(source, /lessonFlow\.correctCompleted\([\s\S]*nowIso,dataMode\)/);
});

test('admin demo lesson review, recall, void and correction are no longer blocked by the demo write deny list', () => {
  const source = fs.readFileSync(path.join(root, 'admin/index.js'), 'utf8');
  const start = source.indexOf('demoModeWriteActions = new Set([');
  const end = source.indexOf(']);', start);
  assert.ok(start >= 0 && end > start, 'demo write deny list exists');
  const denyList = source.slice(start, end);
  for (const action of ['reviewLessonLog', 'recallLessonLog', 'voidLessonLog', 'correctCompletedLesson']) {
    assert.equal(denyList.includes(action), false, action + ' is enabled only after transaction isolation');
  }
});

test('admin lesson transaction guard requires explicit markers for every linked record', () => {
  const source = fs.readFileSync(path.join(root, 'admin/lessonFlow.js'), 'utf8');
  for (const field of ['booking', 'student', 'teacher', 'owner', 'pkg']) {
    assert.match(source, new RegExp('isDemoRecord\\(' + field + '\\)|isExplicitRealRecord\\(' + field + '\\)'));
  }
  assert.match(source, /pkg\.studentId !== booking\.studentId/);
  assert.match(source, /pkg\.teacherId !== booking\.teacherId/);
  assert.match(source, /owner\.teacherId !== teacher\._id/);
});

test('receipt version mode marker has explicit real and demo variants', () => {
  const source = fs.readFileSync(path.join(root, 'admin/lessonFlow.js'), 'utf8');
  assert.match(source, /function getModeMarker\(mode\)/);
  assert.match(source, /isDemo:true,dataOrigin:'demo'/);
  assert.match(source, /isDemo:false,dataOrigin:'real'/);
  assert.match(source, /\.\.\.getModeMarker\(mode\)/);
});
