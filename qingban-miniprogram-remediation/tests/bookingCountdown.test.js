const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {getBookingPresentation}=require('../miniprogram/utils/bookingPresentation');

test('confirmed bookings show a countdown to class start and refreshable in-progress time',()=>{
  const now=Date.parse('2026-12-28T10:00:00.000Z');
  const future=getBookingPresentation({status:'confirmed',scheduledAt:'2026-12-28T11:00:00.000Z',durationHours:1},now);
  assert.equal(future.classCountdownText,'距开课1小时0分');
  const ongoing=getBookingPresentation({status:'confirmed',scheduledAt:'2026-12-28T09:30:00.000Z',durationHours:1},now);
  assert.equal(ongoing.classCountdownText,'课程进行中，预计结束0小时30分');
});

test('awaiting receipt shows elapsed time after class end while parent confirmation keeps its own deadline countdown',()=>{
  const now=Date.parse('2026-12-28T10:00:00.000Z');
  const awaiting=getBookingPresentation({status:'confirmed',scheduledAt:'2026-12-28T08:00:00.000Z',durationHours:1},now);
  assert.equal(awaiting.status,'awaiting_receipt');
  assert.equal(awaiting.classCountdownText,'已过课1小时0分，等待老师提交回执');
  const pendingParent=getBookingPresentation({status:'pending_parent_confirm',scheduledAt:'2026-12-28T08:00:00.000Z',durationHours:1,parentDeadlineAt:'2026-12-28T12:00:00.000Z'},now);
  assert.equal(pendingParent.parentRemainingText,'剩余2小时0分');
});

test('My Bookings pins confirmed and receipt-related work above ended records and renders the timer',()=>{
  const js=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/student/bookings/index.js'),'utf8');
  const wxml=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/student/bookings/index.wxml'),'utf8');
  assert.match(js,/confirmed:0,awaiting_receipt:1,pending_review:2/);
  assert.match(js,/startRefreshTimer/);
  assert.match(wxml,/classCountdownText/);
  assert.match(wxml,/parentRemainingText/);
});
