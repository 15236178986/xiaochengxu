const test=require('node:test');
const assert=require('node:assert/strict');
const {getLessonCompletedAt,getReplayWindow}=require('../cloudfunctions/student/replayAccess');
const adminReplay=require('../cloudfunctions/admin/replayAccess');

test('replay expiry starts from teacher-reported lesson completion, not later parent confirmation',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z',scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:1};
  assert.equal(getLessonCompletedAt(booking),'2026-12-20T11:00:00.000Z');
  const window=getReplayWindow(booking,'2026-12-27T10:59:59.999Z');
  assert.equal(window.expired,false);
  assert.equal(window.expiryAt,'2026-12-27T11:00:00.000Z');
});

test('legacy replay records fall back to receipt submission then scheduled lesson end, never parent confirmation',()=>{
  assert.equal(getLessonCompletedAt({submittedAt:'2026-12-21T09:00:00.000Z',confirmedAt:'2026-12-24T09:00:00.000Z'}),'2026-12-21T09:00:00.000Z');
  assert.equal(getLessonCompletedAt({scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:1,confirmedAt:'2026-12-24T09:00:00.000Z'}),'2026-12-20T11:00:00.000Z');
});

test('replay expires exactly seven days after completion and unknown dates stay distinct from expired',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z'};
  assert.equal(getReplayWindow(booking,'2026-12-27T10:59:59.999Z').expired,false);
  assert.equal(getReplayWindow(booking,'2026-12-27T11:00:00.000Z').expired,true);
  const unknown=getReplayWindow({confirmedAt:'2026-12-25T10:00:00.000Z'},'2026-12-28T10:00:00.000Z');
  assert.equal(unknown.unknown,true);
  assert.equal(unknown.expired,false);
});

test('admin and student cloud functions use the same replay expiry rules',()=>{
  const booking={lessonCompletedAt:'2026-12-20T11:00:00.000Z',confirmedAt:'2026-12-25T11:00:00.000Z'};
  assert.deepEqual(adminReplay.getReplayWindow(booking,'2026-12-27T11:00:00.000Z'),getReplayWindow(booking,'2026-12-27T11:00:00.000Z'));
});
