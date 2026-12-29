const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {getReplayExpiryMs,isReplayExpired}=require('../miniprogram/utils/bookingPresentation');
const {getReplayWindow}=require('../cloudfunctions/student/replayAccess');

const DAY=86400000;
test('student replay expiry is seven days after receipt submission, not lesson completion or parent confirmation',()=>{
  const booking={scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:2,lessonCompletedAt:'2026-12-20T11:00:00.000Z',submittedAt:'2026-12-20T11:05:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z'};
  const expected=Date.parse(booking.submittedAt)+7*DAY;
  assert.equal(getReplayExpiryMs(booking),expected);
  assert.equal(getReplayWindow(booking,'2026-12-27T10:59:59.999Z').expiryMs,expected);
});

test('legacy replay expiry falls back to receipt submission and never invents scheduled time',()=>{
  const legacy={submittedAt:'2026-12-20T12:00:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z'};
  assert.equal(getReplayExpiryMs(legacy),Date.parse(legacy.submittedAt)+7*DAY);
  assert.equal(getReplayWindow({scheduledAt:'2026-12-20T10:00:00.000Z',confirmedAt:'2026-12-23T12:00:00.000Z'},'2026-12-28T00:00:00.000Z').unknown,true);
});

test('replay expiry is inclusive at seven days and unknown timestamps are not mislabeled expired',()=>{
  const booking={lessonCompletedAt:'2026-12-20T12:00:00.000Z',submittedAt:'2026-12-20T12:05:00.000Z'};
  const expiry=Date.parse('2026-12-27T12:05:00.000Z');
  assert.equal(isReplayExpired(booking,expiry-1),false);
  assert.equal(isReplayExpired(booking,expiry),true);
  const unknown=getReplayWindow({confirmedAt:'2026-12-23T12:00:00.000Z'},'2026-12-28T12:00:00.000Z');
  assert.equal(unknown.unknown,true);
  assert.equal(unknown.expired,false);
});

test('student booking API withholds raw replay links and uses server-gated retrieval',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../cloudfunctions/student/index.js'),'utf8');
  assert.match(source,/const replayWindow = getReplayWindow\(b,nowIso\)/);
  assert.match(source,/action === 'getReplayAccess'/);
  assert.match(source,/lessonLog\.replayLink = ''/);
  assert.match(source,/cloud\.getTempFileURL/);
});
