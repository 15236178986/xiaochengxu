const test=require('node:test');
const assert=require('node:assert/strict');
const {buildAccountAccessTransition}=require('../cloudfunctions/admin/accountLifecycle');
const real={isDemo:false,dataOrigin:'real'};
test('disabling an account freezes only remaining packages and cancels only future uncompleted bookings',()=>{
 const user={_id:'s1',role:'student',...real};
 const result=buildAccountAccessTransition({user,action:'disable',by:'admin',at:'2026-12-29T10:00:00.000Z',mode:'real',
  packages:[{_id:'p1',...real,remainingLessons:3},{_id:'p2',...real,remainingLessons:0},{_id:'p3',isDemo:true,dataOrigin:'demo',remainingLessons:8}],
  bookings:[
   {_id:'b1',...real,status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'},
   {_id:'b2',...real,status:'pending_teacher',scheduledAt:'2026-12-28T10:00:00.000Z'},
   {_id:'b3',...real,status:'pending_review',scheduledAt:'2026-12-28T09:00:00.000Z'},
   {_id:'b4',...real,status:'pending_parent_confirm',scheduledAt:'2026-12-28T09:00:00.000Z'}
  ]});
 assert.equal(result.userPatch.status,'disabled');
 assert.deepEqual(result.packageUpdates.map(x=>x.id),['p1']);
 assert.deepEqual(result.bookingUpdates.map(x=>x.id),['b1']);
 assert.equal(result.bookingUpdates[0].data.status,'cancelled');
});
test('renewal restores only account-frozen packages and requires a future expiry date',()=>{
 const user={_id:'s1',role:'student',...real};
 const result=buildAccountAccessTransition({user,action:'renew',validUntil:'2027-01-31T23:59:59.000Z',by:'admin',at:'2026-12-29T10:00:00.000Z',mode:'real',
  packages:[{_id:'p1',...real,remainingLessons:4,frozenByAccountAccess:true},{_id:'p2',...real,remainingLessons:2,accountFrozen:true}]});
 assert.equal(result.userPatch.status,'active');
 assert.deepEqual(result.packageUpdates.map(x=>x.id),['p1']);
 assert.throws(()=>buildAccountAccessTransition({user,action:'renew',validUntil:'2026-12-01',by:'admin',at:'2026-12-29T10:00:00.000Z'}),/未来/);
});
test('account transition rejects cross-mode identities and does not alter completed course workflows',()=>{
 const user={_id:'s1',role:'student',isDemo:true,dataOrigin:'demo'};
 assert.throws(()=>buildAccountAccessTransition({user,action:'disable',by:'admin',at:'2026-12-29T10:00:00.000Z',mode:'real'}),/不属于/);
 const result=buildAccountAccessTransition({user,action:'disable',by:'admin',at:'2026-12-29T10:00:00.000Z',mode:'demo',bookings:[
  {_id:'b1',isDemo:true,dataOrigin:'demo',status:'pending_review',scheduledAt:'2026-12-30T10:00:00.000Z'},
  {_id:'b2',isDemo:true,dataOrigin:'demo',status:'pending_parent_confirm',scheduledAt:'2026-12-30T10:00:00.000Z'}
 ]});
 assert.equal(result.bookingUpdates.length,0);
});
