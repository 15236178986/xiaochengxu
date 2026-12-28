const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function fixtureFor(type) {
  const teacherUser={_id:'teacher-user',_openid:'teacher-openid',role:'teacher',teacherId:'teacher-1',isDemo:false,dataOrigin:'real'};
  const teacher={_id:'teacher-1',userId:'teacher-user',name:'教师甲',isDemo:false,dataOrigin:'real'};
  const student={_id:'student-1',role:'student',trialUsedCount:1,trialQuota:0,managementGiftQuota:0,isDemo:false,dataOrigin:'real'};
  const booking={_id:'booking-1',studentId:'student-1',teacherId:'teacher-1',type,status:'pending_teacher',packageId:type==='formal'?'package-1':'',operationHistory:[],isDemo:false,dataOrigin:'real'};
  const pkg={_id:'package-1',studentId:'student-1',teacherId:'teacher-1',remainingLessons:4,pendingLessons:1,operationHistory:[],isDemo:false,dataOrigin:'real'};
  const writes={booking:0,student:0,package:0};
  function collection(name) {
    if(name==='users') return {
      where(criteria){return{limit(){return{async get(){return{data:criteria._openid===teacherUser._openid?[teacherUser]:[]};}};}};},
      doc(id){return{async get(){return{data:id===student._id?student:id===teacherUser._id?teacherUser:null};},async update({data}){writes.student++;Object.assign(student,data);return{stats:{updated:1}};}};}
    };
    if(name==='teachers') return {doc(id){return{async get(){return{data:id===teacher._id?teacher:null};}};}};
    if(name==='bookings') return {doc(id){return{async get(){return{data:id===booking._id?booking:null};},async update({data}){writes.booking++;Object.assign(booking,data);return{stats:{updated:1}};}};}};
    if(name==='packages') return {doc(id){return{async get(){return{data:id===pkg._id?pkg:null};},async update({data}){writes.package++;Object.assign(pkg,data);return{stats:{updated:1}};}};}};
    throw new Error('unexpected collection '+name);
  }
  const db={command:{},collection,async runTransaction(fn){return fn({collection});}};
  return {db,student,booking,pkg,writes};
}
function loadHandler(db) {
  const original=Module._load;
  const cloud={DYNAMIC_CURRENT_ENV:'test-env',init(){},database(){return db;},getWXContext(){return{OPENID:'teacher-openid'};}};
  Module._load=function(request,parent,isMain){if(request==='wx-server-sdk')return cloud;return original.call(this,request,parent,isMain);};
  try{const p=require.resolve('../cloudfunctions/teacher/index');delete require.cache[p];return require(p);}
  finally{Module._load=original;}
}

test('teacher rejection refunds one formal credit exactly once and records the reason',async()=>{
  const f=fixtureFor('formal'),handler=loadHandler(f.db);
  const result=await handler.main({action:'respondBooking',bookingId:'booking-1',decision:'reject',rejectionReason:'老师临时无法授课'});
  assert.equal(result.ok,true,result.message);
  assert.equal(f.booking.status,'teacher_rejected');
  assert.equal(f.booking.rejectionReason,'老师临时无法授课');
  assert.equal(f.pkg.remainingLessons,5);
  assert.equal(f.pkg.pendingLessons,0);
  assert.equal(f.writes.package,1);
  const second=await handler.main({action:'respondBooking',bookingId:'booking-1',decision:'reject',rejectionReason:'重复请求'});
  assert.equal(second.ok,false);
  assert.equal(f.pkg.remainingLessons,5);
  assert.equal(f.writes.package,1);
});

test('teacher rejection restores the reserved trial quota and used count',async()=>{
  const f=fixtureFor('trial'),handler=loadHandler(f.db);
  const result=await handler.main({action:'respondBooking',bookingId:'booking-1',decision:'reject',rejectionReason:'无法按时授课'});
  assert.equal(result.ok,true,result.message);
  assert.equal(f.student.trialUsedCount,0);
  assert.equal(f.student.trialQuota,1);
  assert.equal(f.student.trialQuotaHistory.at(-1).action,'teacher_reject_trial_refund');
  assert.equal(f.booking.rejectionEntitlementRestored,'trial_quota');
});

test('teacher rejection restores the reserved management gift quota',async()=>{
  const f=fixtureFor('management_gift'),handler=loadHandler(f.db);
  const result=await handler.main({action:'respondBooking',bookingId:'booking-1',decision:'reject',rejectionReason:'无法按时授课'});
  assert.equal(result.ok,true,result.message);
  assert.equal(f.student.managementGiftQuota,1);
  assert.equal(f.student.managementGiftHistory.at(-1).action,'teacher_reject_management_gift_refund');
  assert.equal(f.booking.rejectionEntitlementRestored,'management_gift_quota');
});

test('teacher rejection refuses unknown entitlement types without changing any record',async()=>{
  const f=fixtureFor('teacher_gift'),handler=loadHandler(f.db);
  const result=await handler.main({action:'respondBooking',bookingId:'booking-1',decision:'reject',rejectionReason:'无法按时授课'});
  assert.equal(result.ok,false);
  assert.equal(f.booking.status,'pending_teacher');
  assert.deepEqual(f.writes,{booking:0,student:0,package:0});
});
