const test=require('node:test');
const assert=require('node:assert/strict');
const {buildExpiredAccountTransition}=require('../cloudfunctions/auth/accountExpiry');
test('expired real accounts are disabled, remaining packages frozen and future bookings cancelled',()=>{
 const result=buildExpiredAccountTransition({user:{_id:'s1',role:'student',isDemo:false,dataOrigin:'real'},by:'system',at:'2026-12-29T10:00:00.000Z',
 packages:[{_id:'p1',isDemo:false,dataOrigin:'real',remainingLessons:5}],
 bookings:[{_id:'b1',isDemo:false,dataOrigin:'real',status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'},
 {_id:'b2',isDemo:false,dataOrigin:'real',status:'pending_parent_confirm',scheduledAt:'2026-12-28T10:00:00.000Z'}]});
 assert.equal(result.userPatch.status,'disabled');
 assert.equal(result.packageUpdates[0].data.frozenRemainingLessons,5);
 assert.equal(result.bookingUpdates.length,1);
 assert.equal(result.bookingUpdates[0].id,'b1');
});
test('expired account transition rejects demo or administrator identities',()=>{
 assert.throws(()=>buildExpiredAccountTransition({user:{role:'student',isDemo:true,dataOrigin:'demo'},at:'2026-12-29T10:00:00.000Z'}),/真实/);
 assert.throws(()=>buildExpiredAccountTransition({user:{role:'admin',isDemo:false,dataOrigin:'real'},at:'2026-12-29T10:00:00.000Z'}),/真实/);
});
