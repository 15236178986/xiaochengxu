const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {getLessonCompletedAt,getRecordedLessonCompletedAt,getReplayWindow}=require('../cloudfunctions/student/replayAccess');
const adminReplay=require('../cloudfunctions/admin/replayAccess');

test('replay expiry starts from receipt submission time, not lesson completion or parent confirmation',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z',scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:1};
  assert.equal(getLessonCompletedAt(booking),'2026-12-20T11:05:00.000Z');
  const window=getReplayWindow(booking,'2026-12-27T11:04:59.999Z');
  assert.equal(window.expired,false);
  assert.equal(window.expiryAt,'2026-12-27T11:05:00.000Z');
});

test('legacy replay records use receipt submission but never scheduled time or parent confirmation',()=>{
  assert.equal(getLessonCompletedAt({submittedAt:'2026-12-21T09:00:00.000Z',confirmedAt:'2026-12-24T09:00:00.000Z'}),'2026-12-21T09:00:00.000Z');
  assert.equal(getLessonCompletedAt({scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:1,confirmedAt:'2026-12-24T09:00:00.000Z'}),'');
});

test('replay expires exactly seven days after receipt submission and unknown dates stay distinct from expired',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z'};
  assert.equal(getReplayWindow(booking,'2026-12-27T11:04:59.999Z').expired,false);
  assert.equal(getReplayWindow(booking,'2026-12-27T11:05:00.000Z').expired,true);
  const unknown=getReplayWindow({confirmedAt:'2026-12-25T10:00:00.000Z'},'2026-12-28T10:00:00.000Z');
  assert.equal(unknown.unknown,true);
  assert.equal(unknown.expired,false);
});

test('admin and student cloud functions use the same replay expiry rules',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z',confirmedAt:'2026-12-25T11:00:00.000Z'};
  assert.deepEqual(adminReplay.getReplayWindow(booking,'2026-12-27T11:00:00.000Z'),getReplayWindow(booking,'2026-12-27T11:00:00.000Z'));
});

test('booking presentation starts the seven-day window at receipt submission and distinguishes unknown from expired',()=>{
  const presentation=require('../miniprogram/utils/bookingPresentation');
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z',confirmedAt:'2026-12-24T11:00:00.000Z'};
  assert.equal(presentation.getReplayExpiryMs(booking),Date.parse('2026-12-27T11:05:00.000Z'));
  assert.equal(presentation.isReplayExpired(booking,Date.parse('2026-12-27T11:05:00.000Z')),true);
  const unknown=presentation.getBookingPresentation({hasReplay:true,confirmedAt:'2026-12-25T10:00:00.000Z'},Date.parse('2026-12-28T10:00:00.000Z'));
  assert.equal(unknown.replayExpiryUnknown,true);
  assert.equal(unknown.replayExpired,false);
});

test('student booking list never returns raw replay links and replay retrieval is server-gated',()=>{
  const student=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/student/index.js'),'utf8');
  const pageJs=fs.readFileSync(path.resolve(__dirname,'../miniprogram/pages/student/bookings/index.js'),'utf8');
  const pageWxml=fs.readFileSync(path.resolve(__dirname,'../miniprogram/pages/student/bookings/index.wxml'),'utf8');
  const lessonFlow=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/admin/lessonFlow.js'),'utf8');
  assert.match(student,/action === 'getReplayAccess'/);
  assert.match(student,/cloud\.getTempFileURL/);
  assert.match(student,/fileID:link,maxAge/);
  assert.match(student,/lessonLog\.replayLink = ''/);
  assert.match(student,/hasReplay,/);
  assert.match(pageJs,/action:'getReplayAccess'/);
  assert.match(pageWxml,/item\.hasReplay/);
  assert.match(pageWxml,/onOpenReplay/);
  assert.match(lessonFlow,/lessonCompletedAt/);
  assert.match(lessonFlow,/completedAt:lessonCompletedAt/);
});

test('data views do not label a future confirmed booking as already completed',()=>{
  assert.equal(getRecordedLessonCompletedAt({status:'confirmed',scheduledAt:'2026-12-30T10:00:00.000Z',confirmedAt:'2026-12-28T10:00:00.000Z'}),'');
  assert.equal(getRecordedLessonCompletedAt({lessonCompletedAt:'2026-12-20T11:00:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z'}),'2026-12-20T11:00:00.000Z');
});

test('scheduled time without an actual completion record remains unknown',()=>{
  const window=getReplayWindow({scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:1,confirmedAt:'2026-12-24T09:00:00.000Z'},'2026-12-28T10:00:00.000Z');
  assert.equal(window.unknown,true);
  assert.equal(window.expiryAt,'');
});

test('receipt submission timestamp wins over later accounting completion timestamp',()=>{
  const booking={submittedAt:'2026-12-20T11:00:00.000Z',completedAt:'2026-12-23T12:00:00.000Z'};
  assert.equal(getLessonCompletedAt(booking),'2026-12-20T11:00:00.000Z');
  assert.equal(getRecordedLessonCompletedAt(booking),'2026-12-20T11:00:00.000Z');
});
