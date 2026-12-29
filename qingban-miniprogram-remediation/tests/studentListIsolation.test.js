const test = require('node:test');
const assert = require('node:assert/strict');
const {
  filterStudentOperationalPackages,
  filterStudentOperationalBookings,
  filterPublicTeachersForMode
} = require('../cloudfunctions/student/dataIsolation');

const users = [
  { _id: 'student-1', role: 'student', isDemo: false, dataOrigin: 'real' },
  { _id: 'teacher-user-1', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' },
  { _id: 'teacher-user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true, dataOrigin: 'demo' },
  { _id: 'teacher-user-mismatch', role: 'teacher', teacherId: 'another-id', isDemo: false, dataOrigin: 'real' }
];
const teachers = [
  { _id: 'teacher-1', userId: 'teacher-user-1', isDemo: false, dataOrigin: 'real' },
  { _id: 'teacher-demo', userId: 'teacher-user-demo', isDemo: false, dataOrigin: 'real' },
  { _id: 'teacher-mismatch', userId: 'teacher-user-mismatch', isDemo: false, dataOrigin: 'real' }
];
const packages = [
  { _id: 'package-real', studentId: 'student-1', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' },
  { _id: 'package-conflict-real', studentId: 'student-1', teacherId: 'teacher-1', isDemo: true, dataOrigin: 'real' },
  { _id: 'package-demo', studentId: 'student-1', teacherId: 'teacher-1', isDemo: true, dataOrigin: 'demo' },
  { _id: 'package-demo-teacher', studentId: 'student-1', teacherId: 'teacher-demo', isDemo: false, dataOrigin: 'real' },
  { _id: 'package-other-student', studentId: 'other-student', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
];
const bookings = [
  { _id: 'booking-real', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-real', type: 'formal', isDemo: false, dataOrigin: 'real' },
  { _id: 'booking-conflict-real', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-conflict-real', type: 'formal', isDemo: true, dataOrigin: 'real' },
  { _id: 'booking-trial', studentId: 'student-1', teacherId: 'teacher-1', packageId: '', type: 'trial', isDemo: false, dataOrigin: 'real' },
  { _id: 'booking-demo', studentId: 'student-1', teacherId: 'teacher-1', packageId: '', type: 'trial', isDemo: true, dataOrigin: 'demo' },
  { _id: 'booking-demo-teacher', studentId: 'student-1', teacherId: 'teacher-demo', packageId: '', type: 'trial', isDemo: false, dataOrigin: 'real' },
  { _id: 'booking-demo-package', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-demo', type: 'formal', isDemo: false, dataOrigin: 'real' },
  { _id: 'booking-wrong-package', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-other-student', type: 'formal', isDemo: false, dataOrigin: 'real' },
  { _id: 'booking-formal-no-package', studentId: 'student-1', teacherId: 'teacher-1', packageId: '', type: 'formal', isDemo: false, dataOrigin: 'real' }
];

test('student package list excludes demo packages and invalid teacher ownership', () => {
  const result = filterStudentOperationalPackages(packages, 'student-1', teachers, users);
  assert.deepEqual(result.map(row => row._id), ['package-real']);
});

test('student booking list excludes demo-linked teacher and package records', () => {
  const result = filterStudentOperationalBookings(bookings, 'student-1', teachers, users, packages);
  assert.deepEqual(result.map(row => row._id), ['booking-real', 'booking-trial']);
});

test('public teacher selection excludes disabled and expired teacher login accounts',()=>{
 const now=Date.parse('2026-12-29T12:00:00.000Z');
 const teachers=[
  {_id:'active',userId:'u1',isDemo:false,dataOrigin:'real',status:'active',auditStatus:'approved'},
  {_id:'disabled',userId:'u2',isDemo:false,dataOrigin:'real',status:'active',auditStatus:'approved'},
  {_id:'expired',userId:'u3',isDemo:false,dataOrigin:'real',status:'active',auditStatus:'approved'}
 ];
 const owners=[
  {_id:'u1',role:'teacher',teacherId:'active',isDemo:false,dataOrigin:'real',status:'active'},
  {_id:'u2',role:'teacher',teacherId:'disabled',isDemo:false,dataOrigin:'real',status:'disabled'},
  {_id:'u3',role:'teacher',teacherId:'expired',isDemo:false,dataOrigin:'real',status:'active',validUntil:'2026-12-28'}
 ];
 assert.deepEqual(filterPublicTeachersForMode(teachers,owners,'real',now).map(row=>row._id),['active']);
});
