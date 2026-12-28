const test=require('node:test');
const assert=require('node:assert/strict');
const demoData=require('../cloudfunctions/admin/demoData');
const {buildOperationLog}=require('../cloudfunctions/admin/operationLog');

test('soft-deleted records disappear from normal mode views but remain available to audit aggregation',()=>{
  const users=[
    {_id:'s1',role:'student',name:'已删除学员',status:'deleted',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_soft_delete_miscreated_student',by:'admin1',at:'2026-12-28T10:00:00.000Z',fromStatus:'active',toStatus:'deleted',dataMode:'real'}]},
    {_id:'tu1',role:'teacher',teacherId:'t1',status:'active',isDemo:false,dataOrigin:'real'}
  ];
  const teachers=[{_id:'t1',userId:'tu1',name:'已删除教师',status:'deleted',isDemo:false,dataOrigin:'real'}];
  const packages=[{_id:'p1',studentId:'s1',teacherId:'t1',status:'deleted',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_soft_delete',by:'admin1',at:'2026-12-28T10:01:00.000Z',fromStatus:'active',toStatus:'deleted',dataMode:'real'}]}];
  const bookings=[{_id:'b1',studentId:'s1',teacherId:'t1',type:'trial',status:'deleted',isDemo:false,dataOrigin:'real',operationHistory:[{action:'admin_delete_miscreated_booking',by:'admin1',at:'2026-12-28T10:02:00.000Z',fromStatus:'pending_teacher',toStatus:'deleted',dataMode:'real'}]}];
  const raw={users,teachers,packages,bookings,codes:[],internals:[]};
  const operational=demoData.filterDataForMode(raw,'real');
  assert.equal(operational.users.some(row=>row._id==='s1'),false);
  assert.equal(operational.teachers.some(row=>row._id==='t1'),false);
  assert.equal(operational.packages.some(row=>row._id==='p1'),false);
  assert.equal(operational.bookings.some(row=>row._id==='b1'),false);
  const audit=demoData.filterDataForMode({...raw,includeDeleted:true},'real');
  const logs=buildOperationLog({...audit,mode:'real',admin:{_id:'admin1',name:'管理员'}});
  assert.equal(logs.length,3);
  assert.ok(logs.some(row=>row.objectId==='s1'));
  assert.ok(logs.some(row=>row.objectId==='p1'));
  assert.ok(logs.some(row=>row.objectId==='b1'));
});
