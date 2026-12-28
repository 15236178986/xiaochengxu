const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTeacherPanelData } = require('../cloudfunctions/admin/teacherPanelData');

test('teacher panel aggregates only the selected teacher data and keeps package balances distinct', () => {
  const result = buildTeacherPanelData({
    teacher:{_id:'t1',name:'教师甲'},
    internal:{internalGrade:'A',internalScore:90},
    bookings:[
      {_id:'b1',teacherId:'t1',studentId:'s1',status:'completed',type:'formal',scheduledAt:'2026-12-20'},
      {_id:'b2',teacherId:'t1',studentId:'s1',status:'pending_review',type:'formal',scheduledAt:'2026-12-21'},
      {_id:'b3',teacherId:'t1',studentId:'s2',status:'no_show',type:'trial',scheduledAt:'2026-12-22'},
      {_id:'b4',teacherId:'t2',studentId:'s3',status:'completed',type:'formal'}
    ],
    packages:[
      {_id:'p1',teacherId:'t1',studentId:'s1',status:'active',totalLessons:10,remainingLessons:4,pendingLessons:1,usedLessons:3,noShowLessons:1,voidedLessons:1},
      {_id:'p2',teacherId:'t1',studentId:'s2',status:'closed',totalLessons:5,remainingLessons:0,pendingLessons:0,usedLessons:5,noShowLessons:0,voidedLessons:0},
      {_id:'p3',teacherId:'t2',studentId:'s3',status:'active',totalLessons:99,remainingLessons:99}
    ],
    students:[{_id:'s1',name:'学员甲'},{_id:'s2',name:'学员乙'},{_id:'s3',name:'学员丙'}],
    limit:20
  });
  assert.equal(result.stats.totalBookings,3);
  assert.equal(result.stats.completedBookings,1);
  assert.equal(result.stats.pendingBookings,1);
  assert.equal(result.stats.noShowBookings,1);
  assert.equal(result.stats.formalBookings,2);
  assert.equal(result.stats.trialBookings,1);
  assert.equal(result.stats.studentCount,2);
  assert.equal(result.stats.activePackages,1);
  assert.equal(result.stats.totalPackages,2);
  assert.equal(result.stats.remainingLessons,4);
  assert.equal(result.stats.pendingLessons,1);
  assert.equal(result.stats.usedLessons,8);
  assert.equal(result.stats.voidedLessons,1);
  assert.deepEqual(new Set(result.students.map(x=>x._id)),new Set(['s1','s2']));
  assert.deepEqual(result.packages.map(x=>x._id),['p1','p2']);
  assert.equal(result.internal.internalGrade,'A');
});

test('teacher panel recent bookings are sorted newest first and bounded', () => {
  const bookings = Array.from({length:35},(_,i)=>({
    _id:'b'+i,teacherId:'t1',studentId:'s1',status:'completed',
    scheduledAt:new Date(Date.UTC(2026,0,1+i)).toISOString()
  }));
  const result = buildTeacherPanelData({teacher:{_id:'t1'},bookings,packages:[],students:[],limit:10});
  assert.equal(result.recentBookings.length,10);
  assert.equal(result.recentBookings[0]._id,'b34');
  assert.equal(result.recentBookings[9]._id,'b25');
});

test('teacher data panel exposes teacher, package and recent booking operation histories',()=>{
  const result=buildTeacherPanelData({
    teacher:{_id:'t1',name:'教师甲',operationHistory:[{action:'admin_audit_teacher'}],teacherGiftHistory:[{action:'grant'}]},
    packages:[{_id:'p1',teacherId:'t1',studentId:'s1',operationHistory:[{action:'admin_renew'}]}],
    bookings:[{_id:'b1',teacherId:'t1',studentId:'s1',status:'confirmed',operationHistory:[{action:'teacher_accept'}]}],
    students:[{_id:'s1',name:'学员甲'}]
  });
  assert.equal(result.operationHistory.length,1);
  assert.equal(result.teacherGiftHistory.length,1);
  assert.equal(result.packages[0].operationHistory.length,1);
  assert.equal(result.recentBookings[0].operationHistory.length,1);
});
