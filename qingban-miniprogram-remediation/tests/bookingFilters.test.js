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

test('replay expiry is based on scheduled lesson end, not parent confirmation time', () => {
  const booking = { scheduledAt:'2026-12-18T12:00:00.000Z', durationHours:2, confirmedAt:'2026-12-20T12:00:00.000Z' };
  assert.equal(getReplayExpiryMs(booking), Date.parse('2026-12-18T14:00:00.000Z') + 7 * 86400000);
});

test('replay expires seven days after scheduled lesson end and not before', () => {
  const booking = { scheduledAt:'2026-12-20T12:00:00.000Z', durationHours:1, confirmedAt:'2026-12-23T12:00:00.000Z' };
  const expiry = Date.parse('2026-12-27T13:00:00.000Z');
  assert.equal(isReplayExpired(booking, expiry - 1), false);
  assert.equal(isReplayExpired(booking, expiry), true);
  assert.equal(isReplayExpired(booking, expiry + 1), true);
});

test('replay with missing scheduled lesson time is treated as unavailable, not given an invented expiry', () => {
  assert.equal(getReplayExpiryMs({ confirmedAt:'2026-12-20T12:00:00.000Z' }), null);
});

test('student booking feed withholds replay links after the seven-day scheduled lesson window', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/student/index.js'), 'utf8');
  assert.match(source, /const expiryMs = getReplayExpiryMs\(b\);/);
  assert.match(source, /require\('\.\/replayExpiry'\)/);
  assert.match(source, /Date\.parse\(nowIso\) >= expiryMs/);
  assert.match(source, /if \(lessonLog && replayExpired\) lessonLog\.replayLink = ''/);
});

test('minute refresh recalculates presentation without discarding search or category state', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/student/bookings/index.js'), 'utf8');
  assert.match(source, /rawBookings/);
  assert.match(source, /applyFilters\(\)/);
  assert.match(source, /onSearchInput/);
  assert.match(source, /onSelectFilter/);
  assert.match(source, /this\.setData\(\{bookings:rows\},\(\)=>this\.applyFilters\(\)\)/);
});
