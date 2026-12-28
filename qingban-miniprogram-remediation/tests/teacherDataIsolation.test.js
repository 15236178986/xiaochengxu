const test = require('node:test');
const assert = require('node:assert/strict');
const { isDemoRecord, filterTeacherOperationalData } = require('../cloudfunctions/teacher/dataIsolation');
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
