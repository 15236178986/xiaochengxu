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
  }), /未明确归属真实数据/);
});

test('real teacher requires a matching real teacher account', () => {
  assert.equal(guard.assertOperationalTeacher(
    { _id: 'teacher-real', userId: 'user-real', isDemo: false, dataOrigin: 'real' },
    { _id: 'user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' }
  )._id, 'teacher-real');
});

test('demo teacher and mismatched owner are rejected', () => {
  assert.throws(() => guard.assertOperationalTeacher(
    { _id: 'teacher-demo', userId: 'user-demo', isDemo: true },
    { _id: 'user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true }
  ), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalTeacher(
    { _id: 'teacher-real', userId: 'user-real', isDemo: false, dataOrigin: 'real' },
    { _id: 'user-real', role: 'teacher', teacherId: 'another-teacher', isDemo: false, dataOrigin: 'real' }
  ), /账号关联不匹配/);
});

test('demo and missing packages are rejected before renewal', () => {
  assert.throws(() => guard.assertOperationalPackage(null), /课时包不存在/);
  assert.throws(() => guard.assertOperationalPackage({
    _id: 'package-demo', isDemo: true, dataOrigin: 'demo'
  }), /未明确归属真实数据/);
});

test('package closure requires real student, real teacher and matching teacher account ownership', () => {
  const pkg = { _id: 'package-real', studentId: 'student-real', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
  const student = { _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' };
  const teacher = { _id: 'teacher-real', userId: 'teacher-user', isDemo: false, dataOrigin: 'real' };
  const owner = { _id: 'teacher-user', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
  assert.equal(guard.assertOperationalPackageOwnership(pkg, student, teacher, owner)._id, 'package-real');
  assert.throws(() => guard.assertOperationalPackageOwnership(
    pkg, { ...student, isDemo: true, dataOrigin: 'demo' }, teacher, owner
  ), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalPackageOwnership(
    pkg, student, teacher, { ...owner, teacherId: 'another-teacher' }
  ), /账号关联不匹配/);
});

test('user binding reset rejects demo/admin targets and records an admin audit event', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  const start = source.indexOf("if (action === 'resetUserBinding')");
  const end = source.indexOf("if (action === 'assignOrRenewPackage')", start);
  assert.ok(start >= 0 && end > start, 'binding reset handler must exist');
  const handler = source.slice(start, end);
  assert.match(handler, /!isExplicitRealRecord\(target\)/);
  assert.match(handler, /target\.role === 'admin'/);
  assert.match(handler, /assertOperationalStudent\(target\)/);
  assert.match(handler, /assertOperationalTeacher\(teacher, target\)/);
  assert.match(handler, /action: 'admin_reset_user_binding'/);
  assert.match(handler, /by: openid/);
});


test('administrator operational guards reject conflicting or incomplete real markers', () => {
  const student = { _id: 'student-real', role: 'student', isDemo: true, dataOrigin: 'real' };
  const teacher = { _id: 'teacher-real', userId: 'teacher-user', isDemo: false, dataOrigin: 'real' };
  const owner = { _id: 'teacher-user', role: 'teacher', teacherId: 'teacher-real', isDemo: true, dataOrigin: 'real' };
  const pkg = { _id: 'package-real', studentId: 'student-real', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };

  assert.throws(() => guard.assertOperationalStudent(student), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalTeacher(teacher, owner), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalPackage({ ...pkg, dataOrigin: undefined }), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalPackage({ ...pkg, isDemo: true }), /未明确归属真实数据/);
});

test('admin lesson workflow reuses the shared explicit real-data marker guard', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/lessonFlow.js'), 'utf8');
  assert.match(source, /const \{ isDemoRecord, isExplicitRealRecord \} = require\('\.\/operationalGuard'\)/);
  assert.match(source, /isExplicitRealRecord\(booking\)/);
  assert.doesNotMatch(source, /function isDemoRecord\(/);
});


test('teacher internal records must be explicitly real and linked to the same teacher', () => {
  const realInternal = { _id: 'ti-real', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
  assert.equal(guard.assertOperationalTeacherInternal(realInternal, 'teacher-real')._id, 'ti-real');
  assert.throws(() => guard.assertOperationalTeacherInternal(
    { ...realInternal, isDemo: true, dataOrigin: 'demo' }, 'teacher-real'
  ), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalTeacherInternal(
    { ...realInternal, dataOrigin: undefined }, 'teacher-real'
  ), /未明确归属真实数据/);
  assert.throws(() => guard.assertOperationalTeacherInternal(realInternal, 'another-teacher'), /教师关联不匹配/);
});

test('admin teacher audit and violation handlers guard linked teacher internal records before update', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  const auditStart = source.indexOf("if (action === 'auditTeacher')");
  const violationStart = source.indexOf("if (action === 'recordViolation')", auditStart);
  const inviteStart = source.indexOf("if (action === 'generateInviteCode')", violationStart);
  assert.ok(auditStart >= 0 && violationStart > auditStart && inviteStart > violationStart);
  const audit = source.slice(auditStart, violationStart);
  const violation = source.slice(violationStart, inviteStart);
  assert.match(audit, /assertOperationalTeacherInternal\(tiRes\.data\[0\], teacherId\)/);
  assert.match(violation, /assertOperationalTeacherInternal\(ti, teacherId\)/);
});
