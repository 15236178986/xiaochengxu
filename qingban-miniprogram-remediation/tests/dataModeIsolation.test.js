const test=require('node:test');
const assert=require('node:assert/strict');
const {filterDataForMode,isExplicitRealRecord,belongsToMode}=require('../cloudfunctions/admin/demoData');
const {filterStudentDataForMode}=require('../cloudfunctions/student/dataIsolation');
const {filterTeacherDataForMode}=require('../cloudfunctions/teacher/dataIsolation');
function fixtures(){
 const users=[
  {_id:'real-student',_openid:'rs',role:'student',isDemo:false,dataOrigin:'real'},
  {_id:'real-teacher-user',_openid:'rt',role:'teacher',teacherId:'real-teacher',isDemo:false,dataOrigin:'real'},
  {_id:'demo-student',_openid:'ds',role:'student',isDemo:true,dataOrigin:'demo'},
  {_id:'demo-teacher-user',_openid:'dt',role:'teacher',teacherId:'demo-teacher',isDemo:true,dataOrigin:'demo'},
  {_id:'unknown-student',_openid:'us',role:'student'}
 ];
 const teachers=[
  {_id:'real-teacher',userId:'real-teacher-user',isDemo:false,dataOrigin:'real'},
  {_id:'demo-teacher',userId:'demo-teacher-user',isDemo:true,dataOrigin:'demo'},
  {_id:'unknown-teacher',userId:'unknown-student'},
  {_id:'real-row-demo-owner',userId:'demo-teacher-user',isDemo:false,dataOrigin:'real'}
 ];
 const packages=[
  {_id:'real-package',studentId:'real-student',teacherId:'real-teacher',isDemo:false,dataOrigin:'real'},
  {_id:'demo-package',studentId:'demo-student',teacherId:'demo-teacher',isDemo:true,dataOrigin:'demo'},
  {_id:'linked-demo-package',studentId:'demo-student',teacherId:'demo-teacher'},
  {_id:'unknown-package',studentId:'unknown-student',teacherId:'unknown-teacher'},
  {_id:'real-cross-package',studentId:'demo-student',teacherId:'demo-teacher',isDemo:false,dataOrigin:'real'}
 ];
 const bookings=[
  {_id:'real-booking',studentId:'real-student',teacherId:'real-teacher',packageId:'real-package',type:'formal',isDemo:false,dataOrigin:'real'},
  {_id:'demo-booking',studentId:'demo-student',teacherId:'demo-teacher',packageId:'demo-package',type:'formal',isDemo:true,dataOrigin:'demo'},
  {_id:'linked-demo-booking',studentId:'demo-student',teacherId:'demo-teacher',packageId:'linked-demo-package',type:'formal'},
  {_id:'real-cross-booking',studentId:'demo-student',teacherId:'demo-teacher',packageId:'real-cross-package',type:'formal',isDemo:false,dataOrigin:'real'},
  {_id:'unknown-booking',studentId:'unknown-student',teacherId:'unknown-teacher',packageId:'',type:'trial'}
 ];
 const codes=[
  {_id:'real-code',usedByOpenid:'rs',isDemo:false,dataOrigin:'real'},
  {_id:'demo-code',usedByOpenid:'ds',isDemo:true,dataOrigin:'demo'},
  {_id:'unknown-code'}
 ];
 const internals=[
  {_id:'real-internal',teacherId:'real-teacher',isDemo:false,dataOrigin:'real'},
  {_id:'demo-internal',teacherId:'demo-teacher',isDemo:true,dataOrigin:'demo'},
  {_id:'unknown-internal',teacherId:'unknown-teacher'}
 ];
 return{users,teachers,packages,bookings,codes,internals};
}
test('explicit real marker requires both isDemo:false and dataOrigin:real',()=>{
 assert.equal(isExplicitRealRecord({isDemo:false,dataOrigin:'real'}),true);
 assert.equal(isExplicitRealRecord({isDemo:false}),false);
 assert.equal(isExplicitRealRecord({dataOrigin:'real'}),false);
 assert.equal(isExplicitRealRecord({isDemo:true,dataOrigin:'demo'}),false);
 assert.equal(belongsToMode({isDemo:false,dataOrigin:'demo'},'demo'),false);
 assert.equal(belongsToMode({isDemo:false,dataOrigin:'demo'},'real'),false);
});
test('admin mode filter returns only real records and excludes unknown and demo-linked records',()=>{
 const result=filterDataForMode(fixtures(),'real');
 assert.deepEqual(result.users.map(x=>x._id),['real-student','real-teacher-user']);
 assert.deepEqual(result.teachers.map(x=>x._id),['real-teacher']);
 assert.deepEqual(result.packages.map(x=>x._id),['real-package']);
 assert.deepEqual(result.bookings.map(x=>x._id),['real-booking']);
 assert.deepEqual(result.codes.map(x=>x._id),['real-code']);
 assert.deepEqual(result.internals.map(x=>x._id),['real-internal']);
});
test('admin mode filter returns only demo records and safe demo-linked legacy records',()=>{
 const result=filterDataForMode(fixtures(),'demo');
 assert.deepEqual(result.users.map(x=>x._id),['demo-student','demo-teacher-user']);
 assert.deepEqual(result.teachers.map(x=>x._id),['demo-teacher']);
 assert.deepEqual(result.packages.map(x=>x._id).sort(),['demo-package','linked-demo-package']);
 assert.deepEqual(result.bookings.map(x=>x._id).sort(),['demo-booking','linked-demo-booking']);
 assert.deepEqual(result.codes.map(x=>x._id),['demo-code']);
 assert.deepEqual(result.internals.map(x=>x._id),['demo-internal']);
});
test('mode filter rejects unknown modes instead of falling back to real or demo',()=>{
 assert.throws(()=>filterDataForMode(fixtures(),'unclassified'),/invalid data mode/i);
 assert.throws(()=>filterDataForMode(fixtures(),''),/invalid data mode/i);
});
test('student mode filter keeps only same-mode teacher, package and booking relationships',()=>{
 const f=fixtures();
 const demo=filterStudentDataForMode({student:f.users.find(x=>x._id==='demo-student'),packages:f.packages,bookings:f.bookings,teachers:f.teachers,teacherUsers:f.users.filter(x=>x.role==='teacher'),mode:'demo'});
 assert.deepEqual(demo.packages.map(x=>x._id).sort(),['demo-package','linked-demo-package']);
 assert.deepEqual(demo.bookings.map(x=>x._id).sort(),['demo-booking','linked-demo-booking']);
 const real=filterStudentDataForMode({student:f.users.find(x=>x._id==='real-student'),packages:f.packages,bookings:f.bookings,teachers:f.teachers,teacherUsers:f.users.filter(x=>x.role==='teacher'),mode:'real'});
 assert.deepEqual(real.packages.map(x=>x._id),['real-package']);
 assert.deepEqual(real.bookings.map(x=>x._id),['real-booking']);
});
test('teacher mode filter keeps only same-mode student, package and booking relationships',()=>{
 const f=fixtures();
 const demo=filterTeacherDataForMode({teacher:f.teachers.find(x=>x._id==='demo-teacher'),teacherOwner:f.users.find(x=>x._id==='demo-teacher-user'),students:f.users.filter(x=>x.role==='student'),packages:f.packages,bookings:f.bookings,mode:'demo'});
 assert.deepEqual(demo.students.map(x=>x._id),['demo-student']);
 assert.deepEqual(demo.packages.map(x=>x._id).sort(),['demo-package','linked-demo-package']);
 assert.deepEqual(demo.bookings.map(x=>x._id).sort(),['demo-booking','linked-demo-booking']);
 const real=filterTeacherDataForMode({teacher:f.teachers.find(x=>x._id==='real-teacher'),teacherOwner:f.users.find(x=>x._id==='real-teacher-user'),students:f.users.filter(x=>x.role==='student'),packages:f.packages,bookings:f.bookings,mode:'real'});
 assert.deepEqual(real.students.map(x=>x._id),['real-student']);
 assert.deepEqual(real.packages.map(x=>x._id),['real-package']);
 assert.deepEqual(real.bookings.map(x=>x._id),['real-booking']);
});
test('student and teacher mode filters reject a target identity from another mode',()=>{
 const f=fixtures();
 assert.throws(()=>filterStudentDataForMode({student:f.users.find(x=>x._id==='real-student'),packages:f.packages,bookings:f.bookings,teachers:f.teachers,teacherUsers:f.users.filter(x=>x.role==='teacher'),mode:'demo'}),/identity does not match data mode/i);
 assert.throws(()=>filterStudentDataForMode({student:f.users.find(x=>x._id==='demo-teacher-user'),packages:f.packages,bookings:f.bookings,teachers:f.teachers,teacherUsers:f.users.filter(x=>x.role==='teacher'),mode:'demo'}),/identity does not match data mode/i);
 assert.throws(()=>filterTeacherDataForMode({teacher:f.teachers.find(x=>x._id==='demo-teacher'),teacherOwner:f.users.find(x=>x._id==='demo-teacher-user'),students:f.users.filter(x=>x.role==='student'),packages:f.packages,bookings:f.bookings,mode:'real'}),/identity does not match data mode/i);
});


test('public teacher discovery selects only teachers and owners in the requested mode', () => {
 const { filterPublicTeachersForMode } = require('../cloudfunctions/student/dataIsolation');
 const f = fixtures();
 assert.deepEqual(filterPublicTeachersForMode(f.teachers, f.users, 'real').map(row => row._id), ['real-teacher']);
 assert.deepEqual(filterPublicTeachersForMode(f.teachers, f.users, 'demo').map(row => row._id), ['demo-teacher']);
});
