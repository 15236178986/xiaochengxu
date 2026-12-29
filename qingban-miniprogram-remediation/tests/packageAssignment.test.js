const test=require('node:test');
const assert=require('node:assert/strict');
const {assertNoActivePackageDuplicate,assertPackageCanReceiveRenewal}=require('../cloudfunctions/admin/packageAssignment');
const mode=(row,value)=>value==='demo'?row.isDemo===true&&row.dataOrigin==='demo':row.isDemo===false&&row.dataOrigin==='real';
test('one active package per student, teacher and subject is enforced only within the same data mode',()=>{
 const real={_id:'p1',studentId:'s1',teacherId:'t1',subject:'数学',status:'active',isDemo:false,dataOrigin:'real'};
 assert.throws(()=>assertNoActivePackageDuplicate([real],{studentId:'s1',teacherId:'t1',subject:'数学',mode:'real',belongsToMode:mode}),/使用追加录/);
 assert.equal(assertNoActivePackageDuplicate([real],{studentId:'s1',teacherId:'t1',subject:'数学',mode:'demo',belongsToMode:mode}),true);
 assert.equal(assertNoActivePackageDuplicate([{...real,status:'closed'}],{studentId:'s1',teacherId:'t1',subject:'数学',mode:'real',belongsToMode:mode}),true);
});
test('only active unfrozen packages for active accounts can receive additions',()=>{
 assert.equal(assertPackageCanReceiveRenewal({status:'active'},{status:'active'}),true);
 assert.throws(()=>assertPackageCanReceiveRenewal({status:'active',accountFrozen:true},{status:'active'}),/冻结/);
 assert.throws(()=>assertPackageCanReceiveRenewal({status:'active'},{status:'disabled'}),/停用/);
 assert.throws(()=>assertPackageCanReceiveRenewal({status:'closed'},{status:'active'}),/进行中/);
});
