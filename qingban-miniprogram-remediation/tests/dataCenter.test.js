const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDataCenterData, isCourseRecord, filterLessonLogVersionsForMode } = require('../cloudfunctions/admin/dataCenter');

test('data center builds four perspective categories and deduplicates cross-category totals',()=>{
  const now='2026-12-28T12:00:00.000Z';
  const bookings=[
    {_id:'b1',studentId:'s1',teacherId:'t1',status:'completed',type:'formal',scheduledAt:'2026-12-20T10:00:00.000Z',lessonLog:{knowledgePoints:'分数',replayLink:'https://video'},operationHistory:[{action:'teacher_submit'},{action:'admin_approve'}]},
    {_id:'b2',studentId:'s1',teacherId:'t1',status:'pending_teacher',type:'formal',scheduledAt:'2026-12-30T10:00:00.000Z',operationHistory:[]},
    {_id:'b3',studentId:'s2',teacherId:'t2',status:'confirmed',type:'trial',scheduledAt:'2026-12-20T10:00:00.000Z'},
    {_id:'b4',studentId:'s2',teacherId:'t2',status:'cancelled',type:'formal',scheduledAt:'2026-12-22T10:00:00.000Z'},
    {_id:'b5',studentId:'s1',teacherId:'t2',status:'no_show',type:'formal',scheduledAt:'2026-12-21T10:00:00.000Z'}
  ];
  const result=buildDataCenterData({
    users:[{_id:'s1',role:'student',name:'学员甲',grade:'五年级'},{_id:'s2',role:'student',name:'学员乙'}],
    teachers:[{_id:'t1',name:'教师甲'},{_id:'t2',name:'教师乙'}],
    packages:[{_id:'p1',studentId:'s1',teacherId:'t1',status:'active',totalLessons:10,remainingLessons:4,pendingLessons:1,usedLessons:3,noShowLessons:1,voidedLessons:1}],
    bookings,
    lessonLogVersions:[{_id:'v1',bookingId:'b1',version:1},{_id:'v2',bookingId:'b1',version:2}],
    now
  });
  assert.equal(result.studentOrders.length,5);
  assert.equal(result.teacherOrders.length,5);
  assert.equal(result.studentCourses.length,3);
  assert.equal(result.teacherCourses.length,3);
  assert.equal(result.summary.uniqueOrders,5);
  assert.equal(result.summary.uniqueCourses,3);
  assert.equal(result.summary.uniqueRecordsAcrossFourCategories,5);
  assert.equal(result.summary.categoryRowCountSum,16);
  assert.equal(result.studentOrders.find(x=>x.bookingId==='b1').lessonLogVersionCount,2);
  assert.equal(result.studentOrders.find(x=>x.bookingId==='b1').operationCount,2);
  assert.equal(result.studentRows.find(x=>x._id==='s1').trialCount,0);
  assert.equal(result.studentRows.find(x=>x._id==='s2').trialCount,1);
  assert.equal(result.studentRows.find(x=>x._id==='s1').remainingLessons,4);
  assert.equal(result.teacherRows.find(x=>x._id==='t1').remainingLessons,4);
});

test('course classification includes confirmed bookings and receipt/completed states',()=>{
  const now='2026-12-28T12:00:00.000Z';
  assert.equal(isCourseRecord({status:'completed'},now),true);
  assert.equal(isCourseRecord({status:'pending_review'},now),true);
  assert.equal(isCourseRecord({status:'confirmed',scheduledAt:'2026-12-20T10:00:00.000Z'},now),true);
  assert.equal(isCourseRecord({status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'},now),true);
  assert.equal(isCourseRecord({status:'pending_teacher'},now),false);
  assert.equal(isCourseRecord({status:'cancelled'},now),false);
});

test('student summaries include trial, gift, compensation, and package balance records',()=>{
  const result=buildDataCenterData({
    users:[{_id:'s1',role:'student',name:'学员甲'}],
    teachers:[{_id:'t1',name:'教师甲'}],
    packages:[{_id:'p1',studentId:'s1',teacherId:'t1',status:'active',remainingLessons:2,pendingLessons:1,usedLessons:1}],
    bookings:[
      {_id:'b1',studentId:'s1',teacherId:'t1',status:'completed',type:'trial',lessonTag:'trial'},
      {_id:'b2',studentId:'s1',teacherId:'t1',status:'completed',type:'formal',lessonTag:'teacher_gift'},
      {_id:'b3',studentId:'s1',teacherId:'t1',status:'completed',type:'courtesy',lessonTag:'courtesy'}
    ],
    lessonLogVersions:[],now:'2026-12-28T12:00:00.000Z'
  });
  const student=result.studentRows[0];
  assert.equal(student.trialCount,1);
  assert.equal(student.giftCount,1);
  assert.equal(student.compensationCount,1);
  assert.equal(student.remainingLessons,2);
  assert.equal(student.pendingLessons,1);
  assert.equal(student.usedLessons,1);
});

test('receipt versions inherit real mode only when legacy-unmarked and reject conflicting markers',()=>{
  const {filterLessonLogVersionsForMode}=require('../cloudfunctions/admin/dataCenter');
  const rows=[
    {_id:'v-real',bookingId:'b1',isDemo:false,dataOrigin:'real'},
    {_id:'v-demo',bookingId:'b1',isDemo:true,dataOrigin:'demo'},
    {_id:'v-legacy',bookingId:'b1'},
    {_id:'v-conflict',bookingId:'b1',isDemo:false,dataOrigin:'real',isExample:true},
    {_id:'v-other',bookingId:'b2',isDemo:false,dataOrigin:'real'}
  ];
  assert.deepEqual(filterLessonLogVersionsForMode(rows,new Set(['b1']),'real').map(x=>x._id),['v-real','v-legacy']);
  assert.deepEqual(filterLessonLogVersionsForMode(rows,new Set(['b1']),'demo').map(x=>x._id),['v-demo']);
});

test('receipt versions are isolated by mode and legacy unmarked versions inherit real mode only',()=>{
  const rows=[
    {_id:'v-real',bookingId:'b1',isDemo:false,dataOrigin:'real'},
    {_id:'v-demo',bookingId:'b2',isDemo:true,dataOrigin:'demo'},
    {_id:'v-legacy',bookingId:'b1'},
    {_id:'v-conflict',bookingId:'b1',isDemo:false,dataOrigin:'demo'},
    {_id:'v-other',bookingId:'b3',isDemo:false,dataOrigin:'real'}
  ];
  const ids=new Set(['b1','b2']);
  assert.deepEqual(filterLessonLogVersionsForMode(rows,ids,'real').map(x=>x._id),['v-real','v-legacy']);
  assert.deepEqual(filterLessonLogVersionsForMode(rows,ids,'demo').map(x=>x._id),['v-demo']);
});


test('data center includes independently stored complaints in student summaries',()=>{
  const result=buildDataCenterData({
    users:[{_id:'s1',role:'student',name:'学员甲'}],
    teachers:[{_id:'t1',name:'教师甲'}],
    packages:[],
    bookings:[{_id:'b1',studentId:'s1',teacherId:'t1',status:'completed',type:'formal'}],
    complaints:[{_id:'c1',studentId:'s1',teacherId:'t1',bookingId:'b1',problemType:'课堂质量',description:'具体问题',status:'pending',isDemo:false,dataOrigin:'real'}],
    lessonLogVersions:[],now:'2026-12-29T12:00:00.000Z'
  });
  assert.equal(result.studentRows[0].complaintCount,1);
  assert.equal(result.studentRows[0].complaintRecords[0]._id,'c1');
  assert.equal(result.summary.complaintCount,1);
});