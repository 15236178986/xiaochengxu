const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin booking card opens a nearby order detail modal without page-end scrolling', () => {
  const js = read('miniprogram/pages/admin/bookings/index.js');
  const wxml = read('miniprogram/pages/admin/bookings/index.wxml');
  const wxss = read('miniprogram/pages/admin/bookings/index.wxss');
  assert.match(js, /showDetail/);
  assert.match(js, /detailBooking/);
  assert.match(js, /onOpenDetail/);
  assert.match(js, /onCloseDetail/);
  assert.match(wxml, /bindtap="onOpenDetail"/);
  assert.match(wxml, /wx:if="{{showDetail && detailBooking}}"/);
  assert.match(wxml, /class="detail-modal-mask"/);
  assert.match(wxss, /position:\s*fixed/);
});

test('order detail modal exposes booking identity, timeline, lesson log and audit history', () => {
  const wxml = read('miniprogram/pages/admin/bookings/index.wxml');
  for (const field of [
    'detailBooking._id','detailBooking.studentName','detailBooking.teacherName',
    'detailBooking.subject','detailBooking.displayTime','detailBooking.status',
    'detailBooking.durationHours','detailBooking.packageId','detailBooking.confirmedAt',
    'detailBooking.lessonLog.knowledgePoints','detailBooking.lessonLog.replayLink',
    'detailBooking.operationHistory'
  ]) assert.ok(wxml.includes(field), 'missing detail field: '+field);
});
