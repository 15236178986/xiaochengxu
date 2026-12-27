const test = require('node:test');
const assert = require('node:assert/strict');
const guard = require('../cloudfunctions/admin/operationalGuard');

test('real student is accepted for administrator quota operations', () => {
  assert.equal(guard.assertOperationalStudent({
    _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real'
  })._id, 'student-real');
});

test('demo student is rejected before quota mutation', () => {
  assert.throws(() => guard.assertOperationalStudent({
    _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo'
  }), /示例学员/);
});

test('real teacher requires a matching real teacher account', () => {
  assert.equal(guard.assertOperationalTeacher(
    { _id: 'teacher-real', userId: 'user-real', isDemo: false },
    { _id: 'user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false }
  )._id, 'teacher-real');
});

test('demo teacher and mismatched owner are rejected', () => {
  assert.throws(() => guard.assertOperationalTeacher(
    { _id: 'teacher-demo', userId: 'user-demo', isDemo: true },
    { _id: 'user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true }
  ), /示例教师/);
  assert.throws(() => guard.assertOperationalTeacher(
    { _id: 'teacher-real', userId: 'user-real', isDemo: false },
    { _id: 'user-real', role: 'teacher', teacherId: 'another-teacher', isDemo: false }
  ), /账号关联不匹配/);
});

test('demo and missing packages are rejected before renewal', () => {
  assert.throws(() => guard.assertOperationalPackage(null), /课时包不存在/);
  assert.throws(() => guard.assertOperationalPackage({
    _id: 'package-demo', isDemo: true, dataOrigin: 'demo'
  }), /示例课时包/);
});
