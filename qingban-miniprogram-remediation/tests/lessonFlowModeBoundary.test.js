const test = require('node:test');
const assert = require('node:assert/strict');
const { assertOperationalBookingMode } = require('../cloudfunctions/admin/operationalGuard');

function records(mode) {
  const demo = mode === 'demo';
  const marker = demo
    ? { isDemo: true, dataOrigin: 'demo' }
    : { isDemo: false, dataOrigin: 'real' };
  return {
    booking: { _id: 'booking-1', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-1', type: 'formal', ...marker },
    student: { _id: 'student-1', role: 'student', ...marker },
    teacher: { _id: 'teacher-1', userId: 'teacher-user-1', ...marker },
    teacherOwner: { _id: 'teacher-user-1', role: 'teacher', teacherId: 'teacher-1', ...marker },
    pkg: { _id: 'package-1', studentId: 'student-1', teacherId: 'teacher-1', ...marker }
  };
}

test('booking transaction accepts a fully linked real record set only in real mode', () => {
  assert.equal(assertOperationalBookingMode(records('real'), 'real')._id, 'booking-1');
  assert.throws(() => assertOperationalBookingMode(records('real'), 'demo'), /data mode/i);
});

test('booking transaction accepts a fully linked demo record set only in demo mode', () => {
  assert.equal(assertOperationalBookingMode(records('demo'), 'demo')._id, 'booking-1');
  assert.throws(() => assertOperationalBookingMode(records('demo'), 'real'), /data mode/i);
});

test('booking transaction rejects a demo booking linked to a real student', () => {
  const value = records('demo');
  value.student = { ...value.student, isDemo: false, dataOrigin: 'real' };
  assert.throws(() => assertOperationalBookingMode(value, 'demo'), /student.*data mode/i);
});

test('booking transaction rejects a real booking linked to a demo teacher owner', () => {
  const value = records('real');
  value.teacherOwner = { ...value.teacherOwner, isDemo: true, dataOrigin: 'demo' };
  assert.throws(() => assertOperationalBookingMode(value, 'real'), /teacher.*data mode/i);
});

test('formal booking transaction rejects a package linked to another student or teacher', () => {
  const value = records('real');
  value.pkg = { ...value.pkg, studentId: 'another-student' };
  assert.throws(() => assertOperationalBookingMode(value, 'real'), /package ownership/i);
});

test('formal booking transaction rejects a missing package', () => {
  const value = records('real');
  value.pkg = null;
  assert.throws(() => assertOperationalBookingMode(value, 'real'), /package/i);
});

test('booking transaction rejects unknown mode and missing required relationships', () => {
  const value = records('real');
  assert.throws(() => assertOperationalBookingMode(value, 'staging'), /invalid data mode/i);
  assert.throws(() => assertOperationalBookingMode({ ...value, teacherOwner: null }, 'real'), /teacher/i);
});

test('demo transaction rejects every unmarked related record instead of inferring demo ownership', () => {
  for (const key of ['booking', 'student', 'teacher', 'teacherOwner', 'pkg']) {
    const value = records('demo');
    delete value[key].isDemo;
    delete value[key].dataOrigin;
    assert.throws(() => assertOperationalBookingMode(value, 'demo'), /data mode/i, key);
  }
});
