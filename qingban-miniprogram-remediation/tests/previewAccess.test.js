const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveStudentPreviewAccess } = require('../cloudfunctions/student/dataIsolation');
const { resolveTeacherPreviewAccess } = require('../cloudfunctions/teacher/dataIsolation');

const realAdmin = { _id: 'admin-1', role: 'admin', isDemo: false, dataOrigin: 'real' };
const demoAdmin = { _id: 'fake-admin', role: 'admin', isDemo: true, dataOrigin: 'demo' };
const realStudent = { _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' };
const demoStudent = { _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo' };
const realTeacher = { _id: 'teacher-real', userId: 'teacher-user-real', isDemo: false, dataOrigin: 'real' };
const demoTeacher = { _id: 'teacher-demo', userId: 'teacher-user-demo', isDemo: true, dataOrigin: 'demo' };
const realTeacherOwner = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
const demoTeacherOwner = { _id: 'teacher-user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true, dataOrigin: 'demo' };

test('student preview defaults to real mode and is read-only', () => {
  assert.deepEqual(resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: realStudent }), { mode: 'real', canWrite: false });
});
test('student preview accepts demo student only in demo mode and permits demo workflow', () => {
  assert.deepEqual(resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: demoStudent, dataMode: 'demo' }), { mode: 'demo', canWrite: true });
});
test('student preview rejects real and unclassified targets in demo mode', () => {
  assert.throws(() => resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: realStudent, dataMode: 'demo' }), /mode mismatch/i);
  assert.throws(() => resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: { _id: 'unknown', role: 'student' }, dataMode: 'real' }), /mode mismatch/i);
});
test('student preview rejects non-admin callers and wrong target roles', () => {
  assert.throws(() => resolveStudentPreviewAccess({ adminUser: demoAdmin, targetStudent: demoStudent, dataMode: 'demo' }), /authorized real admin/i);
  assert.throws(() => resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: realTeacher, dataMode: 'real' }), /student identity/i);
});
test('student preview rejects invalid explicit mode values', () => {
  assert.throws(() => resolveStudentPreviewAccess({ adminUser: realAdmin, targetStudent: realStudent, dataMode: 'other' }), /invalid data mode/i);
});
test('teacher preview requires target profile and owner to match the selected mode', () => {
  assert.deepEqual(resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: realTeacher, targetOwner: realTeacherOwner }), { mode: 'real', canWrite: false });
  assert.deepEqual(resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: demoTeacher, targetOwner: demoTeacherOwner, dataMode: 'demo' }), { mode: 'demo', canWrite: true });
});
test('teacher preview rejects mixed-mode profile and owner associations', () => {
  assert.throws(() => resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: demoTeacher, targetOwner: { ...realTeacherOwner, _id: 'teacher-user-demo', teacherId: 'teacher-demo' }, dataMode: 'demo' }), /mode mismatch/i);
  assert.throws(() => resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: realTeacher, targetOwner: { ...demoTeacherOwner, _id: 'teacher-user-real', teacherId: 'teacher-real' }, dataMode: 'real' }), /mode mismatch/i);
});
test('teacher preview rejects invalid target ownership and unclassified records', () => {
  assert.throws(() => resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: demoTeacher, targetOwner: { ...demoTeacherOwner, teacherId: 'other' }, dataMode: 'demo' }), /teacher ownership mismatch/i);
  assert.throws(() => resolveTeacherPreviewAccess({ adminUser: realAdmin, targetTeacher: { _id: 'unknown', userId: 'unknown-owner' }, targetOwner: { _id: 'unknown-owner', role: 'teacher', teacherId: 'unknown' }, dataMode: 'real' }), /mode mismatch/i);
});
