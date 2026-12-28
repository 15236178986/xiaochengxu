const test = require('node:test');
const assert = require('node:assert/strict');
const { isDemoRecord, isRecordForMode, filterTeacherOperationalData, filterTeacherDataForMode } = require('../cloudfunctions/teacher/dataIsolation');
const fs = require('node:fs');
const path = require('node:path');

test('teacher operational lists exclude demo students and linked packages and bookings', () => {
  const result = filterTeacherOperationalData({
    students: [
      { _id: 'real-student', role: 'student', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-student', role: 'student', isDemo: true }
    ],
    packages: [
      { _id: 'real-package', studentId: 'real-student', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-linked-package', studentId: 'demo-student' },
      { _id: 'direct-demo-package', studentId: 'real-student', dataOrigin: 'demo' }
    ],
    bookings: [
      { _id: 'real-booking', studentId: 'real-student', packageId: 'real-package', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-student-booking', studentId: 'demo-student', packageId: 'real-package' },
      { _id: 'demo-package-booking', studentId: 'real-student', packageId: 'demo-linked-package' },
      { _id: 'direct-demo-booking', studentId: 'real-student', packageId: 'real-package', isDemo: true }
    ]
  });

  assert.deepEqual(result.students.map(row => row._id), ['real-student']);
  assert.deepEqual(result.packages.map(row => row._id), ['real-package']);
  assert.deepEqual(result.bookings.map(row => row._id), ['real-booking']);
});

test('teacher demo marker recognizes all supported flags', () => {
  for (const row of [{isDemo:true}, {isExample:true}, {isTest:true}, {dataOrigin:'demo'}]) {
    assert.equal(isDemoRecord(row), true);
  }
  assert.equal(isDemoRecord({isDemo:false,dataOrigin:'real'}), false);
});

test('teacher cloud function applies isolation to dashboard, students, packages, bookings and courtesy recipients', () => {
  const source = fs.readFileSync(path.join(__dirname, '../cloudfunctions/teacher/index.js'), 'utf8');
  assert.match(source, /if \(action === 'getDashboard'\)[\s\S]*filterTeacherOperationalData/);
  assert.match(source, /if \(action === 'listStudents'\)[\s\S]*filterTeacherOperationalData/);
  assert.match(source, /if \(action === 'listPackages'\)[\s\S]*filterTeacherOperationalData/);
  assert.match(source, /if \(action === 'listBookings'\)[\s\S]*filterTeacherOperationalData/);
  const courtesy = source.slice(source.indexOf("if (action === 'createCourtesyLesson')"), source.indexOf("if (action === 'createCourtesyLessonLegacyDisabled')"));
  assert.match(courtesy, /assertStudentForMode\(tx, studentId, mode\)/);
  assert.match(courtesy, /assertTeacherForMode\(tx, teacher\._id, mode/);
  assert.match(source, /if \(!isRecordForMode\(user, 'real'\)\)/);
});

test('teacher mutations reject demo-linked booking and package records', () => {
  const teacher = fs.readFileSync(path.join(__dirname, '../cloudfunctions/teacher/index.js'), 'utf8');
  const lessonFlow = fs.readFileSync(path.join(__dirname, '../cloudfunctions/teacher/lessonFlow.js'), 'utf8');
  const respond = teacher.slice(teacher.indexOf("if (action === 'respondBooking')"), teacher.indexOf("if (action === 'submitLessonLog')"));
  const close = teacher.slice(teacher.indexOf("if (action === 'requestClosePackage')"), teacher.indexOf("if (action === 'listBookings')"));
  assert.match(close, /!isRecordForMode\(pkg, mode\)/);
  assert.match(respond, /!isRecordForMode\(b, mode\)/);
  assert.match(respond, /assertTeacherForMode\(tx, teacher\._id, mode/);
  assert.match(respond, /assertStudentForMode\(tx, b\.studentId, mode\)/);
  assert.match(lessonFlow, /assertOperationalBooking\(tx, booking, mode, expectedTeacherOwnerId\)/);
  assert.match(lessonFlow, /!isRecordForMode\(student, mode\)/);
});

test('admin and automatic lesson transitions validate operational ownership', () => {
  for (const folder of ['teacher', 'admin', 'autoConfirm']) {
    const lessonFlow = fs.readFileSync(path.join(__dirname, '../cloudfunctions', folder, 'lessonFlow.js'), 'utf8');
    assert.match(lessonFlow, /async function assertOperationalBooking/);
    assert.ok(
      /function isDemoRecord/.test(lessonFlow) ||
      lessonFlow.includes("const { isDemoRecord } = require('./operationalGuard')") ||
      lessonFlow.includes("const { isDemoRecord, isExplicitRealRecord } = require('./operationalGuard')") ||
      lessonFlow.includes("const { isDemoRecord } = require('./dataIsolation')") ||
      lessonFlow.includes("const { isDemoRecord, isRecordForMode } = require('./dataIsolation')") ||
      lessonFlow.includes("const { isDemoRecord, belongsToMode } = require('./dataIsolation')") ||
      lessonFlow.includes("const { belongsToMode } = require('./dataIsolation')"),
      folder + ' lesson flow must use a defined or shared demo-data guard'
    );
    if (folder !== 'teacher') {
      assert.doesNotMatch(lessonFlow, /require\(['"]\.\.\/teacher\//, folder + ' must not depend on sibling cloud function files');
    }
    for (const method of ['review', 'releaseExpired', 'complete', 'voidLesson', 'correctCompleted', 'recall']) {
      const start = lessonFlow.indexOf('async function ' + method + '(');
      assert.ok(start >= 0, folder + '/' + method + ' method missing');
      const next = lessonFlow.indexOf('async function ', start + 1);
      const body = lessonFlow.slice(start, next < 0 ? lessonFlow.length : next);
      if (folder === 'autoConfirm' && ['releaseExpired', 'complete'].includes(method)) {
        assert.match(body, /assertOperationalBooking\(tx,b,mode\)/, folder + '/' + method + ' must validate linked records in the selected booking mode');
      } else {
        assert.match(body, /assertOperationalBooking\(tx, ?b(?:, ?mode)?\)/, folder + '/' + method + ' must validate related records in the selected mode');
      }
    }
  }
});


test('teacher data-mode filter contains no linked-record demo fallback', () => {
  const source = fs.readFileSync(path.join(__dirname, '../cloudfunctions/teacher/dataIsolation.js'), 'utf8');
  assert.doesNotMatch(source, /linkedDemo/);
  assert.doesNotMatch(source, /isRecordForMode\\(row, mode, mode === 'demo'\\)/);
});

test('teacher demo preview lists require explicit demo markers on teacher, package and booking records', () => {
  const teacher = { _id: 'demo-teacher', userId: 'demo-owner', isDemo: true, dataOrigin: 'demo' };
  const owner = { _id: 'demo-owner', role: 'teacher', teacherId: teacher._id, isDemo: true, dataOrigin: 'demo' };
  const student = { _id: 'demo-student', role: 'student', isDemo: true, dataOrigin: 'demo' };
  const explicitPackage = { _id: 'explicit-package', teacherId: teacher._id, studentId: student._id, isDemo: true, dataOrigin: 'demo' };
  const unmarkedPackage = { _id: 'unmarked-package', teacherId: teacher._id, studentId: student._id };
  const result = filterTeacherDataForMode({
    teacher,
    teacherOwner: owner,
    students: [student],
    packages: [explicitPackage, unmarkedPackage],
    bookings: [
      { _id: 'explicit-booking', teacherId: teacher._id, studentId: student._id, packageId: explicitPackage._id, type: 'formal', isDemo: true, dataOrigin: 'demo' },
      { _id: 'unmarked-booking', teacherId: teacher._id, studentId: student._id, packageId: explicitPackage._id, type: 'formal' },
      { _id: 'marked-booking-unmarked-package', teacherId: teacher._id, studentId: student._id, packageId: unmarkedPackage._id, type: 'formal', isDemo: true, dataOrigin: 'demo' },
      { _id: 'unmarked-trial', teacherId: teacher._id, studentId: student._id, type: 'trial' }
    ],
    mode: 'demo'
  });

  assert.deepEqual(result.packages.map(row => row._id), ['explicit-package']);
  assert.deepEqual(result.bookings.map(row => row._id), ['explicit-booking']);
});

test('an unmarked teacher profile cannot inherit demo mode from its explicitly demo owner account', () => {
  const owner = { _id: 'demo-owner', role: 'teacher', teacherId: 'unmarked-teacher', isDemo: true, dataOrigin: 'demo' };
  const teacher = { _id: 'unmarked-teacher', userId: owner._id };
  assert.throws(() => filterTeacherDataForMode({
    teacher,
    teacherOwner: owner,
    students: [],
    packages: [],
    bookings: [],
    mode: 'demo'
  }), /identity does not match data mode/);
});

test('teacher mode classifier never infers demo ownership from a linked record', () => {
  assert.equal(isRecordForMode({ _id: 'legacy-linked' }, 'demo'), false);
  assert.equal(isRecordForMode({ _id: 'explicit-demo', isDemo: true, dataOrigin: 'demo' }, 'demo'), true);
  assert.equal(isRecordForMode({ _id: 'conflicting', isDemo: false, dataOrigin: 'demo' }, 'demo'), false);
});


test('admin, student, auto-confirm and teacher active writes stamp their selected data mode', () => {
  const readSource = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
  const admin = readSource('cloudfunctions/admin/lessonFlow.js');
  const student = readSource('cloudfunctions/student/lessonFlow.js');
  const auto = readSource('cloudfunctions/autoConfirm/lessonFlow.js');
  const teacher = readSource('cloudfunctions/teacher/index.js');

  for (const marker of [
    "fromStatus:b.status,dataMode:mode",
    "action:'auto_release',by:'system',at:now,dataMode:mode",
    "action:'admin_approve',by:admin,at:now,dataMode:mode",
    "action:'admin_reject',by:admin,at:now,reason:String(reason).trim().slice(0,500),dataMode:mode",
    "action:\"admin_void\",by:admin,at:now,reason:memo.slice(0,500),formalCreditRestored:restored,dataMode:mode",
    "action:\"admin_correction_created\",by:admin,at:now,sourceBookingId:id,reason:memo.slice(0,500),dataMode:mode",
    "action:\"admin_reverse_for_correction\",by:admin,at:now,reason:memo.slice(0,500),replacementBookingId:add._id,dataMode:mode",
    "action:'admin_recall',by:admin,at:now,reason:String(reason).trim().slice(0,500),dataMode:mode"
  ]) {
    assert.ok(admin.includes(marker), 'admin lesson history marker missing: ' + marker);
  }
  const adminComplete = admin.slice(admin.indexOf('async function complete('), admin.indexOf('async function voidLesson('));
  assert.ok(adminComplete.includes('operationHistory:') && adminComplete.includes('dataMode:mode'));
  const studentComplete = student.slice(student.indexOf('async function complete('), student.indexOf('async function voidLesson('));
  assert.ok(studentComplete.includes('operationHistory:') && studentComplete.includes('dataMode: mode'));
  assert.ok(auto.includes("action:source==='auto'?'auto_complete':'parent_confirm'") && auto.includes('dataMode:mode'));
  assert.ok(teacher.includes("action: 'consume'") && teacher.includes('dataMode: mode'));
});
