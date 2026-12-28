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

test('student cancellation accepts only the selected mode and validates linked packages', () => {
  const source = read('cloudfunctions/student/index.js');
  const cancel = block(source, "if (action === 'cancelBooking')", "if (action === 'confirmLesson')");
  assert.match(cancel, /const mode = isPreviewAdmin \? previewMode : 'real'/);
  assert.match(cancel, /canWritePreview/);
  assert.match(cancel, /mode !== 'demo'/);
  assert.match(cancel, /isRecordForMode\(booking, mode\)/, 'booking must match the resolved mode');
  assert.match(cancel, /isRecordForMode\(pkg, mode\)/, 'linked package must match the resolved mode');
  assert.match(cancel, /pkg\.studentId\s*!==\s*currentStudent\._id/, 'linked package student must match');
  assert.match(cancel, /pkg\.teacherId\s*!==\s*currentTeacher\._id/, 'linked package teacher must match');
});

test('parent confirmation validates operational booking relationships transactionally', () => {
  const source = read('cloudfunctions/student/lessonFlow.js');
  assert.match(source, /async function assertOperationalBooking/, 'student lesson flow needs its own deployable operational guard');
  const complete = block(source, 'async function complete', 'async function voidLesson');
  assert.match(complete, /assertOperationalBooking\(tx,\s*booking,\s*mode\)/, 'parent confirmation must validate the booking and all linked records in the resolved mode');
  const guard = block(source, 'async function assertOperationalBooking', 'async function submit');
  assert.match(guard, /isRecordForMode\(booking, mode\)/, 'guard must match the resolved booking mode');
  assert.match(guard, /isRecordForMode\(student, mode\)/, 'guard must match the linked student mode');
  assert.match(guard, /isRecordForMode\(teacher, mode/ , 'guard must match the linked teacher mode');
  assert.match(guard, /isRecordForMode\(owner, mode\)/, 'guard must match the linked teacher account mode');
  assert.match(guard, /isRecordForMode\(pkg, mode/ , 'guard must match the linked package mode');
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
  assert.match(cancel, /action:\s*'student_cancel_formal'/, 'formal credit restoration must be audited');
  assert.match(cancel, /action:\s*'student_no_show_formal'/, 'formal no-show credit accounting must be audited');
  assert.match(cancel, /fromStatus:\s*booking\.status/, 'history must preserve the prior booking status');
});

test('student teacher discovery and detail exclude demo or mismatched teacher ownership', () => {
  const source = read('cloudfunctions/student/index.js');
  const list = block(source, "if (action === 'listTeachers')", "if (action === 'getTeacherDetail')");
  const detail = block(source, "if (action === 'getTeacherDetail')", "if (action === 'listMyPackages')");
  const isolation = read('cloudfunctions/student/dataIsolation.js');
  assert.match(list, /filterPublicTeachersForMode\(teachers, allUsers, mode\)/, 'teacher discovery must use the mode-scoped public teacher filter');
  assert.match(isolation, /const usersById = indexById\(users\)/, 'public teacher filter must index linked owner accounts');
  assert.match(isolation, /owner\.role === 'teacher'/, 'teacher owner must have the teacher role');
  assert.match(isolation, /owner\.teacherId === teacher\._id/, 'teacher profile must match its owner account');
  assert.match(detail, /const scoped = filterStudentDataForMode\(/,
    'teacher detail must use the shared mode-scoped relationship filter');
  assert.match(detail, /activePackages:teacherPackages\.filter\(pkg=>pkg\.status==='active'\)/,
    'teacher detail must expose only active packages from the scoped relationship result');
  assert.match(isolation, /const modePackages = packages\.filter\(/,
    'the shared filter must exclude packages outside the selected mode');
});


test('demo student preview can confirm only a demo booking through the mode-aware lesson transaction', () => {
  const index = read('cloudfunctions/student/index.js');
  const handler = block(index, "if (action === 'confirmLesson')", "if (action === 'confirmLessonLegacyDisabled')");
  assert.match(handler, /const mode = isPreviewAdmin \? previewMode : 'real'/);
  assert.match(handler, /canWritePreview/);
  assert.match(handler, /mode !== 'demo'/);
  assert.match(handler, /lessonFlow\.complete\(bookingId, 'parent', nowIso, student\._id, mode\)/);

  const flow = read('cloudfunctions/student/lessonFlow.js');
  const guard = block(flow, 'async function assertOperationalBooking', 'async function submit');
  assert.match(guard, /isRecordForMode\(booking, mode\)/);
  assert.match(guard, /isRecordForMode\(student, mode\)/);
  assert.match(guard, /isRecordForMode\(teacher, mode\)/);
  assert.match(guard, /isRecordForMode\(owner, mode\)/);
  assert.match(guard, /isRecordForMode\(pkg, mode\)/);
  const complete = block(flow, 'async function complete', 'async function voidLesson');
  assert.match(complete, /mode = 'real'/);
  assert.match(complete, /assertOperationalBooking\(tx, booking, mode\)/);
  assert.match(complete, /dataMode: mode/);
});

test('student demo confirmation does not alter a real package or booking', () => {
  const flow = read('cloudfunctions/student/lessonFlow.js');
  const complete = block(flow, 'async function complete', 'async function voidLesson');
  assert.match(complete, /!isRecordForMode\(pkg, mode\)/);
  assert.match(complete, /dataMode: mode/);
});
