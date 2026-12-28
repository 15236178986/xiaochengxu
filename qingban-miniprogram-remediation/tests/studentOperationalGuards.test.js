const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const block = (source, start, end) => {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing source block: ${start}`);
  return source.slice(from, to);
};

test('student authentication and admin preview reject demo identities', () => {
  const source = read('cloudfunctions/student/index.js');
  const auth = block(source, 'async function requireStudent', 'function isPublicTeacher');
  assert.match(auth, /isRecordForMode\(user, 'real'\)/, 'only explicitly real student/admin accounts may enter operational student flows');
  assert.match(auth, /resolveStudentPreviewAccess/, 'admin preview must validate the selected target against the requested data mode');
});

test('formal booking cannot reserve a demo or mismatched package', () => {
  const source = read('cloudfunctions/student/index.js');
  const create = block(source, "if (action === 'createBooking')", "if (action === 'cancelBooking')");
  assert.match(create, /isRecordForMode\(pkg, mode\)/, 'formal booking must reject packages outside the selected mode');
  assert.match(create, /pkg\.studentId\s*!==\s*currentStudent\._id/, 'package must belong to the authenticated student');
  assert.match(create, /pkg\.teacherId\s*!==\s*currentTeacher\._id/, 'package must belong to the selected teacher');
});

test('student cancellation rejects demo bookings and invalid linked packages', () => {
  const source = read('cloudfunctions/student/index.js');
  const cancel = block(source, "if (action === 'cancelBooking')", "if (action === 'confirmLesson')");
  assert.match(cancel, /isRecordForMode\(b, 'real'\)/, 'student cancellation must reject demo and unclassified bookings');
  assert.match(cancel, /isRecordForMode\(p, 'real'\)/, 'student cancellation must reject demo and unclassified packages');
  assert.match(cancel, /p\.studentId\s*!==\s*currentStudent\._id/, 'linked package student must match');
  assert.match(cancel, /p\.teacherId\s*!==\s*b\.teacherId/, 'linked package teacher must match');
});

test('parent confirmation validates operational booking relationships transactionally', () => {
  const source = read('cloudfunctions/student/lessonFlow.js');
  assert.match(source, /async function assertOperationalBooking/, 'student lesson flow needs its own deployable operational guard');
  const complete = block(source, 'async function complete', 'async function voidLesson');
  assert.match(complete, /assertOperationalBooking\(tx,\s*booking\)/, 'parent confirmation must validate the booking and all linked records');
  const guard = block(source, 'async function assertOperationalBooking', 'async function submit');
  assert.match(guard, /isRecordForMode\(booking, 'real'\)/, 'guard must reject demo and unclassified bookings');
  assert.match(guard, /isRecordForMode\(pkg, 'real'\)/, 'guard must reject demo and unclassified packages');
  assert.match(guard, /student\.role !== 'student'/, 'guard must verify the student role');
  assert.match(guard, /owner\.teacherId !== teacher\._id/, 'guard must verify teacher account ownership');
  assert.match(guard, /pkg\.studentId !== booking\.studentId/, 'guard must verify package student ownership');
});

test('student package and booking lists do not expose directly marked demo records', () => {
  const source = read('cloudfunctions/student/index.js');
  const packages = block(source, "if (action === 'listMyPackages')", "if (action === 'listMyBookings')");
  const bookings = block(source, "if (action === 'listMyBookings')", "if (action === 'createBooking')");
  assert.match(packages, /filterStudentOperationalPackages/, 'student package list must filter demo and linked records');
  assert.match(bookings, /filterStudentOperationalBookings/, 'student booking list must filter demo and linked records');
});

test('student cancellation records the reason and prior status for every cancellation path', () => {
  const source = read('cloudfunctions/student/index.js');
  const cancel = block(source, "if (action === 'cancelBooking')", "if (action === 'confirmLesson')");
  assert.equal((cancel.match(/operationHistory:/g) || []).length, 5,
    'three booking transitions and two formal package balance changes each need an operation-history entry');
  assert.match(cancel, /action:\s*'student_cancel'/, 'ordinary cancellation must be identified');
  assert.match(cancel, /action:\s*'student_no_show'/, 'late formal cancellation must be identified as no-show');
  assert.match(cancel, /action:'student_cancel_formal'/, 'formal credit restoration must be audited');
  assert.match(cancel, /action:'student_no_show_formal'/, 'formal no-show credit accounting must be audited');
  assert.match(cancel, /fromStatus:\s*b\.status/, 'history must preserve the prior booking status');
});

test('student teacher discovery and detail exclude demo or mismatched teacher ownership', () => {
  const source = read('cloudfunctions/student/index.js');
  const list = block(source, "if (action === 'listTeachers')", "if (action === 'getTeacherDetail')");
  const detail = block(source, "if (action === 'getTeacherDetail')", "if (action === 'listMyPackages')");
  assert.match(list, /usersById/, 'teacher discovery must resolve each teacher owner');
  assert.match(list, /owner\.role === 'teacher'/, 'teacher owner must have the teacher role');
  assert.match(list, /owner\.teacherId === t\._id/, 'teacher profile must match its owner account');
  assert.match(detail, /\.filter\(pkg => isRecordForMode\(pkg, 'real'\)\)/,
    'teacher detail must not expose directly marked demo packages');
});
