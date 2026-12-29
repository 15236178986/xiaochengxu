const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { filterBookings, BOOKING_FILTERS } = require('../miniprogram/utils/bookingFilters');
const { getReplayExpiryMs, isReplayExpired } = require('../miniprogram/utils/bookingPresentation');

const rows = [
  { _id:'1', status:'pending_teacher', teacherName:'张老师', subject:'数学', type:'formal', lessonTag:'正课' },
  { _id:'2', status:'pending_parent_confirm', teacherName:'李老师', subject:'英语', type:'trial', lessonTag:'试听' },
  { _id:'3', status:'completed', teacherName:'张老师', subject:'物理', type:'formal', lessonTag:'正课' },
  { _id:'4', status:'cancelled', teacherName:'王老师', subject:'数学', type:'comp_trial', lessonTag:'补偿试课' },
  { _id:'5', status:'reversed', teacherName:'赵老师', subject:'化学', type:'formal', lessonTag:'正课' }
];

test('booking categories cover every supported status without overlap', () => {
  const groupedStatuses = ['pending','completed','otherEnded'].flatMap(key => BOOKING_FILTERS[key]);
  assert.equal(new Set(groupedStatuses).size, groupedStatuses.length);
  assert.deepEqual(new Set(BOOKING_FILTERS.all), new Set(groupedStatuses));
  assert.deepEqual(new Set(BOOKING_FILTERS.all), new Set([
    'pending_teacher','confirmed','awaiting_receipt','pending_review','revision_required',
    'pending_parent_confirm','pending_confirm','completed','teacher_rejected','reversed',
    'recalled','voided','cancelled','no_show'
  ]));
});

test('filterBookings combines category and keyword without mutating source rows', () => {
  const result = filterBookings(rows, 'pending', '李老师');
  assert.deepEqual(result.map(row => row._id), ['2']);
  assert.equal(rows.length, 5);
});

test('filterBookings searches teacher, subject and lesson type fields case-insensitively', () => {
  assert.deepEqual(filterBookings(rows, 'all', '物理').map(row => row._id), ['3']);
  assert.deepEqual(filterBookings(rows, 'all', '试听').map(row => row._id), ['2']);
  assert.deepEqual(filterBookings(rows, 'all', 'wang').map(row => row._id), []);
});

test('replay expiry starts from receipt submission time, not lesson completion or parent confirmation', () => {
  const booking = {
    scheduledAt:'2026-12-18T12:00:00.000Z',
    durationHours:2,
    lessonCompletedAt:'2026-12-20T10:00:00.000Z',
    submittedAt:'2026-12-20T10:05:00.000Z',
    confirmedAt:'2026-12-23T12:00:00.000Z'
  };
  assert.equal(getReplayExpiryMs(booking), Date.parse('2026-12-27T10:05:00.000Z'));
});

test('replay expires exactly seven days after receipt submission', () => {
  const booking = { lessonCompletedAt:'2026-12-20T12:00:00.000Z', submittedAt:'2026-12-20T12:05:00.000Z', confirmedAt:'2026-12-23T12:00:00.000Z' };
  const expiry = Date.parse('2026-12-27T12:05:00.000Z');
  assert.equal(isReplayExpired(booking, expiry - 1), false);
  assert.equal(isReplayExpired(booking, expiry), true);
  assert.equal(isReplayExpired(booking, expiry + 1), true);
});

test('legacy replay records fall back to receipt submission and missing completion time remains unknown', () => {
  assert.equal(getReplayExpiryMs({ submittedAt:'2026-12-20T12:00:00.000Z', confirmedAt:'2026-12-24T12:00:00.000Z' }), Date.parse('2026-12-27T12:00:00.000Z'));
  assert.equal(getReplayExpiryMs({ scheduledAt:'2026-12-20T12:00:00.000Z', confirmedAt:'2026-12-24T12:00:00.000Z' }), null);
  assert.equal(isReplayExpired({ scheduledAt:'2026-12-20T12:00:00.000Z' }, Date.parse('2027-01-01T00:00:00.000Z')), false);
});

test('student booking feed withholds raw replay URL and exposes only guarded replay metadata', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/student/index.js'), 'utf8');
  assert.match(source, /const replayWindow = getReplayWindow\(b,nowIso\)/);
  assert.match(source, /action === 'getReplayAccess'/);
  assert.match(source, /lessonLog\.replayLink = ''/);
  assert.match(source, /replayExpiryUnknown: hasReplay && replayWindow\.unknown/);
  assert.match(source, /cloud\.getTempFileURL/);
  const page = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/student/bookings/index.js'), 'utf8');
  assert.match(page, /action:'getReplayAccess'/);
  assert.match(page, /onOpenReplay/);
});

test('minute refresh recalculates presentation without discarding search or category state', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/student/bookings/index.js'), 'utf8');
  assert.match(source, /rawBookings/);
  assert.match(source, /applyFilters\(\)/);
  assert.match(source, /onSearchInput/);
  assert.match(source, /onSelectFilter/);
  assert.match(source, /this\.setData\(\{bookings:rows\},\(\)=>this\.applyFilters\(\)\)/);
});
