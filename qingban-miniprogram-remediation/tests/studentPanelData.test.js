const test=require('node:test');
const assert=require('node:assert/strict');
const {buildStudentPanelData}=require('../cloudfunctions/admin/studentPanelData');

test('student detail panel includes profile, packages, bookings, trial, gifts and compensation',()=>{
  const result=buildStudentPanelData({
    student:{_id:'s1',name:'学员甲',grade:'五年级',phone:'123',school:'学校',trialQuotaHistory:[{action:'admin_adjust_trial_quota',before:1,after:2,by:'admin1',at:'2026-12-28T10:00:00.000Z'}]},
    packages:[{_id:'p1',studentId:'s1',teacherId:'t1',teacherName:'教师甲',status:'active',totalLessons:10,remainingLessons:4,pendingLessons:1,usedLessons:3,noShowLessons:1,voidedLessons:1,operationHistory:[{action:'admin_adjust_remaining_lessons',remainingBefore:5,remainingAfter:4}]}],
    bookings:[
      {_id:'b1',studentId:'s1',teacherId:'t1',type:'trial',lessonTag:'trial',status:'completed',lessonLog:{knowledgePoints:'分数'},operationHistory:[{action:'teacher_submit'}]},
      {_id:'b2',studentId:'s1',teacherId:'t1',type:'formal',lessonTag:'teacher_gift',status:'completed'},
      {_id:'b3',studentId:'s1',teacherId:'t1',type:'courtesy',lessonTag:'courtesy',status:'completed'},
      {_id:'b4',studentId:'s1',teacherId:'t1',type:'formal',lessonTag:'formal',status:'pending_teacher'}
    ],
    lessonLogVersions:[{_id:'v1',bookingId:'b1',version:1}],
    now:'2026-12-28T12:00:00.000Z'
  });
  assert.equal(result.student.name,'学员甲');
  assert.equal(result.stats.bookingCount,4);
  assert.equal(result.stats.courseCount,3);
  assert.equal(result.stats.trialCount,1);
  assert.equal(result.stats.giftCount,1);
  assert.equal(result.stats.compensationCount,1);
  assert.equal(result.stats.remainingLessons,4);
  assert.equal(result.bookingRecords[0].lessonLogVersions.length,1);
  assert.equal(result.trialRecords.length,1);
  assert.equal(result.giftRecords.length,1);
  assert.equal(result.compensationRecords.length,1);
  assert.equal(result.packages.length,1);
  assert.equal(result.packages[0].operationHistory.length,1);
  assert.equal(result.accountOperationHistory.length,1);
});

test('student detail panel reads optional complaint history without inventing records',()=>{
  const empty=buildStudentPanelData({student:{_id:'s1'},bookings:[],packages:[]});
  assert.equal(empty.stats.complaintCount,0);
  assert.deepEqual(empty.complaintRecords,[]);
  const existing=buildStudentPanelData({student:{_id:'s1',complaintHistory:[{id:'c1',status:'open'}]}});
  assert.equal(existing.stats.complaintCount,1);
});

test('student detail includes only mode-scoped selected and favorite teacher relationships',()=>{
  const result=buildStudentPanelData({
    student:{_id:'s1',favoriteTeacherIds:['t1','t2'],selectedTeacherIds:['t2','t3']},
    teachers:[{_id:'t1',userId:'u1',name:'收藏老师',status:'active',subjects:['数学']},{_id:'t2',userId:'u2',name:'已选老师',status:'off',subjects:['英语']}],
    teacherUsers:[{_id:'u1',role:'teacher',teacherId:'t1'},{_id:'u2',role:'teacher',teacherId:'t2'}]
  });
  assert.deepEqual(result.teacherRelations.map(row=>row.teacherId),['t1','t2','t3']);
  assert.equal(result.teacherRelations[0].isFavorite,true);
  assert.equal(result.teacherRelations[0].isSelected,false);
  assert.equal(result.teacherRelations[1].isFavorite,true);
  assert.equal(result.teacherRelations[1].isSelected,true);
  assert.equal(result.teacherRelations[2].status,'missing');
});


test('student detail panel includes independent complaint collection rows',()=>{
  const result=buildStudentPanelData({
    student:{_id:'s1',role:'student'},
    complaints:[{_id:'c1',studentId:'s1',teacherId:'t1',bookingId:'b1',status:'pending'}]
  });
  assert.equal(result.stats.complaintCount,1);
  assert.equal(result.complaintRecords[0]._id,'c1');
});

test('student panel exposes pending complaint and parent confirmation counters',()=>{
  const result=buildStudentPanelData({
    student:{_id:'s1',role:'student'},
    bookings:[{_id:'b1',studentId:'s1',status:'pending_parent_confirm'}],
    complaints:[{_id:'c1',studentId:'s1',bookingId:'b1',teacherId:'t1',status:'pending'}]
  });
  assert.equal(result.stats.pendingComplaintCount,1);
  assert.equal(result.stats.pendingConfirmCount,1);
});
