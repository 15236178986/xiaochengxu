const test=require('node:test');
const assert=require('node:assert/strict');
const {buildOperationLog,operationContent}=require('../cloudfunctions/admin/operationLog');

test('operation log aggregates booking, package, student quota and teacher operations with operator roles',()=>{
  const result=buildOperationLog({
    users:[{_id:'s1',role:'student',name:'学员甲',isDemo:false,dataOrigin:'real',trialQuotaHistory:[{action:'admin_adjust_trial_quota',before:1,after:2,by:'admin1',at:'2026-12-28T10:00:00.000Z',reason:'不展示原因'}]}],
    teachers:[{_id:'t1',name:'教师甲',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_audit_teacher',by:'admin-openid',at:'2026-12-28T10:01:00.000Z',auditStatus:'approved'}]}],
    packages:[{_id:'p1',studentId:'s1',teacherId:'t1',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_adjust_remaining_lessons',by:'admin1',at:'2026-12-28T10:02:00.000Z',remainingBefore:4,remainingAfter:3}]}],
    bookings:[{_id:'b1',studentId:'s1',teacherId:'t1',isDemo:false,dataOrigin:'real',operationHistory:[{action:'teacher_accept',by:'t1',at:'2026-12-28T10:03:00.000Z',fromStatus:'pending_teacher',toStatus:'confirmed'}]}],
    codes:[{_id:'c1',code:'STU-1',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_generate_invite_code',by:'admin-openid',at:'2026-12-28T10:04:00.000Z'}]}],
    internals:[],
    admin:{_id:'admin1',openid:'admin-openid',name:'管理员甲'},
    mode:'real'
  });
  assert.equal(result.length,5);
  const student=result.find(row=>row.objectId==='s1');
  assert.equal(student.objectType,'学员');
  assert.equal(student.operatorRole,'管理员');
  assert.equal(student.oldContent,'1');
  assert.equal(student.newContent,'2');
  assert.equal(Object.hasOwn(student,'reason'),false);
  const teacher=result.find(row=>row.objectId==='t1');
  assert.equal(teacher.operatorRole,'管理员');
  const pkg=result.find(row=>row.objectId==='p1');
  assert.equal(pkg.oldContent,'4');
  assert.equal(pkg.newContent,'3');
  const booking=result.find(row=>row.objectId==='b1');
  assert.equal(booking.operatorRole,'教师');
  assert.equal(booking.oldContent,'pending_teacher');
  assert.equal(booking.newContent,'confirmed');
  assert.equal(result.find(row=>row.objectId==='c1').objectName,'STU-1');
});

test('operation log excludes entries explicitly marked for another mode and never invents old/new values',()=>{
  const rows=buildOperationLog({
    users:[{_id:'s1',role:'student',name:'示例学员',isDemo:true,dataOrigin:'demo',operationHistory:[
      {action:'student_change',by:'s1',at:'2026-12-28T10:00:00.000Z',dataMode:'demo'},
      {action:'wrong_mode',by:'s1',at:'2026-12-28T10:01:00.000Z',dataMode:'real'}
    ]}],
    teachers:[],packages:[],bookings:[],codes:[],internals:[],mode:'demo'
  });
  assert.equal(rows.length,1);
  assert.equal(rows[0].oldContent,'未记录');
  assert.equal(rows[0].newContent,'未记录');
  assert.equal(rows[0].operatorRole,'学员');
});

test('operation content uses explicit before/after fields without leaking reason or memo',()=>{
  assert.equal(operationContent({before:0,after:1,reason:'secret'}).oldContent,'0');
  assert.equal(operationContent({before:0,after:1,reason:'secret'}).newContent,'1');
  assert.equal(operationContent({reason:'x',memo:'y'}).oldContent,'未记录');
  assert.equal(operationContent({reason:'x',memo:'y'}).newContent,'未记录');
});

test('operation log captures status and lifecycle fields whose names end in Before and After',()=>{
  const change=operationContent({statusBefore:'off',statusAfter:'active',isListedBefore:false,isListedAfter:true,reason:'not a column'});
  assert.match(change.oldContent,/statusBefore/);
  assert.match(change.oldContent,/isListedBefore/);
  assert.match(change.newContent,/statusAfter/);
  assert.match(change.newContent,/isListedAfter/);
  assert.doesNotMatch(change.oldContent,/reason/);
  assert.doesNotMatch(change.newContent,/reason/);
});
