const test=require('node:test');
const assert=require('node:assert/strict');
const {assertMiscreatedStudentDeletable,assertMiscreatedBookingDeletable}=require('../cloudfunctions/admin/miscreatedDelete');

const real={isDemo:false,dataOrigin:'real'};
const student={_id:'s1',role:'student',...real,trialUsedCount:1,trialQuota:0};
const teacher={_id:'t1',userId:'tu1',...real};
const owner={_id:'tu1',role:'teacher',teacherId:'t1',...real};
const pkg={_id:'p1',studentId:'s1',teacherId:'t1',status:'active',pendingLessons:1,remainingLessons:4,...real};

test('student soft delete is allowed only when no booking or package references exist',()=>{
  assert.equal(assertMiscreatedStudentDeletable({student,bookings:[],packages:[],mode:'real'}),true);
  assert.throws(()=>assertMiscreatedStudentDeletable({student,bookings:[{_id:'b1'}],packages:[],mode:'real'}),/关联/);
  assert.throws(()=>assertMiscreatedStudentDeletable({student,bookings:[],packages:[pkg],mode:'real'}),/关联/);
  assert.throws(()=>assertMiscreatedStudentDeletable({student:{...student,status:'deleted'},bookings:[],packages:[],mode:'real'}),/已经删除/);
});

test('pending unaccepted formal booking can be soft deleted with one safe package-credit restoration',()=>{
  const booking={_id:'b1',studentId:'s1',teacherId:'t1',packageId:'p1',type:'formal',status:'pending_teacher',...real,operationHistory:[{action:'student_book_formal'}]};
  const result=assertMiscreatedBookingDeletable({booking,student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'});
  assert.equal(result.restoreEntitlement,'formal');
});

test('pending unaccepted trial, compensation trial and management gift bookings restore only their own quota',()=>{
  for(const [type,expected] of [['trial','trial'],['comp_trial','comp_trial'],['management_gift','management_gift']]){
    const booking={_id:'b-'+type,studentId:'s1',teacherId:'t1',type,status:'pending_teacher',...real,operationHistory:[{action:'student_book_'+(type==='management_gift'?'management_gift':type)}]};
    const result=assertMiscreatedBookingDeletable({booking,student,teacher,teacherOwner:owner,pkg:null,versions:[],mode:'real'});
    assert.equal(result.restoreEntitlement,expected);
  }
});

test('cancelled booking can be hidden without a second entitlement refund',()=>{
  const booking={_id:'b1',studentId:'s1',teacherId:'t1',packageId:'p1',type:'formal',status:'cancelled',...real,operationHistory:[{action:'student_book_formal'},{action:'student_cancel'}]};
  const result=assertMiscreatedBookingDeletable({booking,student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'});
  assert.equal(result.restoreEntitlement,'none');
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...booking,operationHistory:[...booking.operationHistory,{action:'admin_audit'}]},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/其他操作记录/);
});

test('accepted, submitted, completed, receipt-versioned, multi-operated or cross-mode bookings fail closed',()=>{
  const base={_id:'b1',studentId:'s1',teacherId:'t1',packageId:'p1',type:'formal',status:'pending_teacher',...real,operationHistory:[{action:'student_book_formal'}]};
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...base,status:'confirmed',acceptedAt:'x'},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/接单/);
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...base,submittedAt:'x'},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/回执/);
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...base,lessonLog:{knowledgePoints:'x'}},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/回执/);
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:base,student,teacher,teacherOwner:owner,pkg,versions:[{_id:'v1'}],mode:'real'}),/回执/);
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...base,operationHistory:[{action:'student_book_formal'},{action:'teacher_accept'}]},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/操作/);
  assert.throws(()=>assertMiscreatedBookingDeletable({booking:{...base,isDemo:true,dataOrigin:'demo'},student,teacher,teacherOwner:owner,pkg,versions:[],mode:'real'}),/模式/);
});
