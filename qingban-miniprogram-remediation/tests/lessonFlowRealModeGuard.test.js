const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../cloudfunctions');
const adminGuard = require(path.join(root, 'admin/operationalGuard'));
const teacherGuard = require(path.join(root, 'teacher/dataIsolation'));
const studentGuard = require(path.join(root, 'student/dataIsolation'));

const real = { isDemo: false, dataOrigin: 'real' };
const demo = { isDemo: true, dataOrigin: 'demo' };
const legacy = {};

test('all three lesson-flow guards accept only explicitly marked real records', () => {
  assert.equal(adminGuard.isExplicitRealRecord(real), true);
  assert.equal(adminGuard.isExplicitRealRecord(demo), false);
  assert.equal(adminGuard.isExplicitRealRecord(legacy), false);
  assert.equal(teacherGuard.isRecordForMode(real, 'real'), true);
  assert.equal(teacherGuard.isRecordForMode(demo, 'real'), false);
  assert.equal(teacherGuard.isRecordForMode(legacy, 'real'), false);
  assert.equal(studentGuard.isRecordForMode(real, 'real'), true);
  assert.equal(studentGuard.isRecordForMode(demo, 'real'), false);
  assert.equal(studentGuard.isRecordForMode(legacy, 'real'), false);
});

test('conflicting or partial real markers are not treated as explicit real records', () => {
  for (const row of [
    { isDemo: false },
    { dataOrigin: 'real' },
    { isDemo: true, dataOrigin: 'real' },
    { isDemo: false, dataOrigin: 'demo' },
    { isDemo: true, dataOrigin: 'demo' }
  ]) {
    assert.equal(adminGuard.isExplicitRealRecord(row), false);
    assert.equal(teacherGuard.isRecordForMode(row, 'real'), false);
    assert.equal(studentGuard.isRecordForMode(row, 'real'), false);
  }
});

test('admin, teacher and student lesson transactions validate every linked record as real', () => {
  const checks = [
    ['admin/lessonFlow.js', /isExplicitRealRecord\(booking\)/, /isExplicitRealRecord\(student\)/, /isExplicitRealRecord\(teacher\)/, /isExplicitRealRecord\(owner\)/, /isExplicitRealRecord\(pkg\)/],
    ['teacher/lessonFlow.js', /assertOperationalBooking\(tx, booking, mode = 'real'/, /!isRecordForMode\(student, mode\)/, /!isRecordForMode\(teacher, mode\)/, /!isRecordForMode\(owner, mode\)/, /!isRecordForMode\(pkg, mode\)/],
    ['student/lessonFlow.js', /assertOperationalBooking\(tx, booking, mode = 'real'/, /!isRecordForMode\(booking, mode\)/, /!isRecordForMode\(student, mode\)/, /!isRecordForMode\(teacher, mode\)/, /!isRecordForMode\(owner, mode\)/, /!isRecordForMode\(pkg, mode\)/]
  ];
  for (const [file, ...patterns] of checks) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const pattern of patterns) assert.match(source, pattern, file + ' must verify ' + pattern);
    assert.match(source, /booking\.studentId !== booking\.studentId|pkg\.studentId !== booking\.studentId|pkg\.studentId === booking\.studentId/);
  }
});

test('lesson-flow mode guard remains fail-closed for unclassified records until demo transactions are implemented', () => {
  const files = ['admin/lessonFlow.js', 'teacher/lessonFlow.js', 'student/lessonFlow.js'];
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    if (file === 'teacher/lessonFlow.js' || file === 'student/lessonFlow.js') {
      assert.match(source, /不属于当前数据模式/, file + ' must fail closed on unclassified and cross-mode records');
    } else {
      assert.match(source, /未明确归属真实数据/, file + ' must fail closed on unclassified records');
    }
  }
});


test('real-mode teacher and student read filters exclude unclassified and cross-linked records', () => {
  const teacherIsolation = require(pathJoin(root, 'teacher/dataIsolation'));
  const studentIsolation = require(pathJoin(root, 'student/dataIsolation'));
  const realStudent = { _id: 's-real', role: 'student', ...real };
  const unknownStudent = { _id: 's-unknown', role: 'student' };
  const realTeacher = { _id: 't-real', userId: 'u-real', ...real };
  const realOwner = { _id: 'u-real', role: 'teacher', teacherId: 't-real', ...real };
  const unknownTeacher = { _id: 't-unknown', userId: 'u-unknown' };
  const unknownOwner = { _id: 'u-unknown', role: 'teacher', teacherId: 't-unknown' };
  const realPackage = { _id: 'p-real', studentId: 's-real', teacherId: 't-real', ...real };
  const unknownPackage = { _id: 'p-unknown', studentId: 's-real', teacherId: 't-real' };
  const realBooking = { _id: 'b-real', studentId: 's-real', teacherId: 't-real', packageId: 'p-real', type: 'formal', ...real };
  const unknownBooking = { _id: 'b-unknown', studentId: 's-real', teacherId: 't-real', packageId: 'p-unknown', type: 'formal' };

  const teacherView = teacherIsolation.filterTeacherOperationalData({
    students: [realStudent, unknownStudent],
    packages: [realPackage, unknownPackage],
    bookings: [realBooking, unknownBooking]
  });
  assert.deepEqual(teacherView.students.map(row => row._id), ['s-real']);
  assert.deepEqual(teacherView.packages.map(row => row._id), ['p-real']);
  assert.deepEqual(teacherView.bookings.map(row => row._id), ['b-real']);

  const studentView = studentIsolation.filterStudentOperationalPackages(
    [realPackage, unknownPackage], 's-real', [realTeacher, unknownTeacher], [realOwner, unknownOwner]
  );
  assert.deepEqual(studentView.map(row => row._id), ['p-real']);
  const studentBookings = studentIsolation.filterStudentOperationalBookings(
    [realBooking, unknownBooking], 's-real', [realTeacher, unknownTeacher], [realOwner, unknownOwner], [realPackage, unknownPackage]
  );
  assert.deepEqual(studentBookings.map(row => row._id), ['b-real']);
  const publicTeachers = studentIsolation.filterPublicTeachersForMode(
    [realTeacher, unknownTeacher], [realOwner, unknownOwner], 'real'
  );
  assert.deepEqual(publicTeachers.map(row => row._id), ['t-real']);
});

function pathJoin(base, child) {
  return require('node:path').join(base, child);
}

test('teacher and student authenticated workbenches require explicit real identity markers', () => {
  const teacherSource = fs.readFileSync(path.join(root, 'teacher/index.js'), 'utf8');
  const studentSource = fs.readFileSync(path.join(root, 'student/index.js'), 'utf8');
  assert.match(teacherSource, /if \(!isRecordForMode\(user, 'real'\)\)/);
  assert.match(teacherSource, /!isRecordForMode\(tRes\.data, 'real'\)/);
  assert.match(studentSource, /!isRecordForMode\(user, 'real'\)/);
  assert.match(studentSource, /!isRecordForMode\(t, 'real'\)/);
});


test('student booking creation and cancellation validate the selected mode and linked records', () => {
  const source = fs.readFileSync(path.join(root, 'student/index.js'), 'utf8');
  const create = source.slice(source.indexOf("if (action === 'createBooking')"), source.indexOf("if (action === 'cancelBooking')"));
  const cancel = source.slice(source.indexOf("if (action === 'cancelBooking')"), source.indexOf("if (action === 'confirmLesson')"));
  assert.match(create, /const mode = isPreviewAdmin \? previewMode : 'real'/);
  assert.match(create, /assertStudentForMode\(tx, student\._id, mode\)/);
  assert.match(create, /assertPublicTeacherForMode\(tx, selectedTeacher\._id, mode\)/);
  assert.match(create, /isRecordForMode\(pkg, mode\)/);
  assert.match(cancel, /const mode = isPreviewAdmin \? previewMode : 'real'/);
  assert.match(cancel, /canWritePreview/);
  assert.match(cancel, /isRecordForMode\(booking, mode\)/);
  assert.match(cancel, /assertStudentForMode\(tx, student\._id, mode\)/);
  assert.match(cancel, /assertTeacherForMode\(tx, booking\.teacherId, mode\)/);
  assert.match(cancel, /isRecordForMode\(pkg, mode\)/);
});

test('teacher package close, booking response and courtesy submission validate selected-mode linked records', () => {
  const source = fs.readFileSync(path.join(root, 'teacher/index.js'), 'utf8');
  const close = source.slice(source.indexOf("if (action === 'requestClosePackage')"), source.indexOf("if (action === 'listBookings')"));
  const respond = source.slice(source.indexOf("if (action === 'respondBooking')"), source.indexOf("if (action === 'submitLessonLog')"));
  const courtesy = source.slice(source.indexOf("if (action === 'createCourtesyLesson')"), source.indexOf("if (action === 'createCourtesyLessonLegacyDisabled')"));
  assert.match(close, /isRecordForMode\(pkg, mode\)/);
  assert.match(close, /assertStudentForMode\(tx, pkg\.studentId, mode\)/);
  assert.match(respond, /isRecordForMode\(b, mode\)/);
  assert.match(respond, /assertTeacherForMode\(tx, teacher\._id, mode/);
  assert.match(respond, /assertStudentForMode\(tx, b\.studentId, mode\)/);
  assert.match(respond, /isRecordForMode\(b, mode\)/);
  assert.match(courtesy, /const mode = isPreviewAdmin \? previewMode : 'real'/);
  assert.match(courtesy, /assertStudentForMode\(tx, studentId, mode\)/);
  assert.match(courtesy, /assertTeacherForMode\(tx, teacher\._id, mode/);
  assert.match(courtesy, /isRecordForMode\(existing, mode\)/, 'idempotent reuse must reject cross-mode existing booking IDs');
  assert.match(courtesy, /\.\.\.getModeMarker\(mode\)/);
});


test('admin and teacher lesson receipt versions inherit the selected data mode', () => {
  const admin = fs.readFileSync(path.join(root, 'admin/lessonFlow.js'), 'utf8');
  const teacher = fs.readFileSync(path.join(root, 'teacher/lessonFlow.js'), 'utf8');
  assert.match(admin, /function getModeMarker\(mode\)/);
  assert.match(admin, /isDemo:true,dataOrigin:'demo'/);
  assert.match(admin, /isDemo:false,dataOrigin:'real'/);
  assert.match(admin, /\.\.\.getModeMarker\(mode\),\s*bookingId:id,version:0/);
  assert.match(admin, /\.\.\.getModeMarker\(mode\),\s*bookingId:id,version:v/);
  assert.match(admin, /\.\.\.getModeMarker\(mode\),\s*bookingId:add\._id,version:1/);
  assert.match(teacher, /function getModeMarker\(mode\)/);
  assert.ok(teacher.includes("isDemo: true, dataOrigin: 'demo'"));
  assert.ok(teacher.includes("isDemo: false, dataOrigin: 'real'"));
  assert.match(teacher, /\.\.\.modeMarker, bookingId: id, version/);
});


test('admin lesson-flow transitions stamp the selected mode on every audit history write', () => {
  const source = fs.readFileSync(path.join(root, 'cloudfunctions/admin/lessonFlow.js'), 'utf8');
  const names = ['review', 'releaseExpired', 'complete', 'voidLesson', 'correctCompleted', 'recall'];
  for (const name of names) {
    const start = source.indexOf('async function ' + name + '(');
    assert.notEqual(start, -1, 'missing admin lesson-flow function: ' + name);
    const end = source.indexOf('async function ', start + 12);
    const block = source.slice(start, end < 0 ? source.length : end);
    assert.match(block, /dataMode:mode/, name + ' must stamp every mode-aware operation history');
  }
});
