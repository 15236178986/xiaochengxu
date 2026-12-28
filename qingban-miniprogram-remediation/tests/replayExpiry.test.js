const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {getReplayExpiryMs}=require('../miniprogram/utils/bookingPresentation');
const {getReplayExpiryMs:getServerReplayExpiryMs}=require('../cloudfunctions/student/replayExpiry');

const HOUR=3600000,DAY=86400000;
test('student replay expiry is seven days after scheduled lesson end, not parent confirmation time',()=>{
  const booking={scheduledAt:'2026-12-20T10:00:00.000Z',durationHours:2,confirmedAt:'2026-12-23T12:00:00.000Z'};
  const expected=Date.parse(booking.scheduledAt)+2*HOUR+7*DAY;
  assert.equal(getReplayExpiryMs(booking),expected);
  assert.equal(getServerReplayExpiryMs(booking),expected);
});

test('replay expiry defaults to one scheduled hour and is unknown when scheduled time is missing',()=>{
  assert.equal(getReplayExpiryMs({scheduledAt:'2026-12-20T10:00:00.000Z'}),Date.parse('2026-12-20T10:00:00.000Z')+HOUR+7*DAY);
  assert.equal(getServerReplayExpiryMs({scheduledAt:'2026-12-20T10:00:00.000Z'}),Date.parse('2026-12-20T10:00:00.000Z')+HOUR+7*DAY);
  assert.equal(getReplayExpiryMs({confirmedAt:'2026-12-23T12:00:00.000Z'}),null);
  assert.equal(getServerReplayExpiryMs({confirmedAt:'2026-12-23T12:00:00.000Z'}),null);
});

test('student booking API uses the same scheduled-end replay expiry helper',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../cloudfunctions/student/index.js'),'utf8');
  assert.match(source,/const expiryMs = getReplayExpiryMs\(b\);/);
  assert.match(source,/require\('\.\/replayExpiry'\)/);
});
