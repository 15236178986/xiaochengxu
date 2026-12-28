const test = require('node:test');
const assert = require('node:assert/strict');
const { assertPackageModeOwnership } = require('../cloudfunctions/admin/packageModeGuard');

function records(mode) {
  const marker = mode === 'demo' ? { isDemo:true, dataOrigin:'demo' } : { isDemo:false, dataOrigin:'real' };
  const teacher = { _id:'teacher-1', userId:'teacher-user-1', ...marker };
  const student = { _id:'student-1', role:'student', ...marker };
  const owner = { _id:'teacher-user-1', role:'teacher', teacherId:'teacher-1', ...marker };
  const pkg = { _id:'package-1', studentId:'student-1', teacherId:'teacher-1', ...marker };
  return { pkg, student, teacher, owner };
}

test('package ownership guard accepts matching real and demo records', () => {
  for (const mode of ['real','demo']) {
    const rows = records(mode);
    assert.equal(assertPackageModeOwnership(rows, mode), rows.pkg);
  }
});

test('package ownership guard rejects package or linked identity from another data mode', () => {
  const demo = records('demo');
  const real = records('real');
  assert.throws(() => assertPackageModeOwnership({ ...demo, student:real.student }, 'demo'), /当前数据模式/);
  assert.throws(() => assertPackageModeOwnership({ ...demo, teacher:real.teacher }, 'demo'), /当前数据模式/);
  assert.throws(() => assertPackageModeOwnership({ ...demo, owner:real.owner }, 'demo'), /当前数据模式/);
  assert.throws(() => assertPackageModeOwnership({ ...demo, pkg:real.pkg }, 'demo'), /当前数据模式/);
});

test('package ownership guard rejects mismatched student or teacher relations', () => {
  const rows = records('real');
  assert.throws(() => assertPackageModeOwnership({ ...rows, pkg:{...rows.pkg,studentId:'other'} }, 'real'), /归属不匹配/);
  assert.throws(() => assertPackageModeOwnership({ ...rows, owner:{...rows.owner,teacherId:'other'} }, 'real'), /教师账号关联不匹配/);
});
