const test=require('node:test');
const assert=require('node:assert/strict');
const {parseExpiry,isExpiredAccount,buildExpiredAccountTransition}=require('../cloudfunctions/autoConfirm/accountExpiry');
test('expiry scanner recognizes only expired real student and teacher accounts',()=>{
 const now=Date.parse('2026-12-29T12:00:00.000Z');
 assert.equal(isExpiredAccount({role:'student',isDemo:false,dataOrigin:'real',validUntil:'2026-12-28'},now),true);
 assert.equal(isExpiredAccount({role:'teacher',isDemo:false,dataOrigin:'real',validUntil:'2026-12-30'},now),false);
 assert.equal(isExpiredAccount({role:'admin',isDemo:false,dataOrigin:'real',validUntil:'2026-12-28'},now),false);
 assert.equal(isExpiredAccount({role:'student',isDemo:true,dataOrigin:'demo',validUntil:'2026-12-28'},now),false);
 assert.equal(parseExpiry('bad-date'),NaN);
});
test('automatic expiry transition preserves completed lesson workflows and freezes remaining balances',()=>{
 const result=buildExpiredAccountTransition({user:{_id:'s1',role:'student',isDemo:false,dataOrigin:'real'},at:'2026-12-29T12:00:00.000Z',
 packages:[{_id:'p1',isDemo:false,dataOrigin:'real',remainingLessons:2}],
 bookings:[{_id:'b1',isDemo:false,dataOrigin:'real',status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'},
 {_id:'b2',isDemo:false,dataOrigin:'real',status:'pending_parent_confirm',scheduledAt:'2026-12-28T10:00:00.000Z'}]});
 assert.equal(result.userPatch.status,'disabled');
 assert.equal(result.packageUpdates.length,1);
 assert.equal(result.bookingUpdates.length,1);
 assert.equal(result.bookingUpdates[0].id,'b1');
});

test('demo account expiry is isolated from real records and processed in demo mode',()=>{
 const now=Date.parse('2026-12-29T12:00:00.000Z');
 const user={_id:'sd',role:'student',isDemo:true,dataOrigin:'demo',validUntil:'2026-12-28'};
 assert.equal(isExpiredAccount(user,now,'demo'),true);
 assert.equal(isExpiredAccount(user,now,'real'),false);
 const plan=buildExpiredAccountTransition({user,mode:'demo',at:'2026-12-29T12:00:00.000Z',
  packages:[{_id:'pd',isDemo:true,dataOrigin:'demo',remainingLessons:2},{_id:'pr',isDemo:false,dataOrigin:'real',remainingLessons:9}],
  bookings:[{_id:'bd',isDemo:true,dataOrigin:'demo',status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'},
   {_id:'br',isDemo:false,dataOrigin:'real',status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z'}]});
 assert.deepEqual(plan.packageUpdates.map(row=>row.id),['pd']);
 assert.deepEqual(plan.bookingUpdates.map(row=>row.id),['bd']);
});
