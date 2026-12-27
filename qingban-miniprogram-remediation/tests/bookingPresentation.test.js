const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const presentation = require('../miniprogram/utils/bookingPresentation');

test('confirmed booking becomes a display-only receipt due state after scheduled end', () => {
  const booking = { status: 'confirmed', scheduledAt: '2026-12-28T09:00:00.000Z', durationHours: 1 };
  assert.equal(presentation.getBookingPresentation(booking, Date.parse('2026-12-28T10:01:00.000Z')).status, 'awaiting_receipt');
  assert.equal(booking.status, 'confirmed', 'display derivation must not mutate persisted status');
});

test('confirmed booking remains waiting to start before its scheduled end', () => {
  const booking = { status: 'confirmed', scheduledAt: '2026-12-28T09:00:00.000Z', durationHours: 1 };
  assert.equal(presentation.getBookingPresentation(booking, Date.parse('2026-12-28T09:59:00.000Z')).status, 'confirmed');
});

test('rejected booking has a safe apology copy message with the teacher reason', () => {
  const result = presentation.getBookingPresentation({
    status: 'teacher_rejected',
    rejectionReason: '临时身体不适'
  }, Date.now());
  assert.equal(result.statusLabel, '老师已拒绝');
  assert.match(result.apologyText, /临时身体不适/);
  assert.match(result.apologyText, /深表歉意/);
});

test('timeline uses created, accepted, receipt, review release and parent confirmation timestamps', () => {
  const result = presentation.getBookingPresentation({
    status: 'completed',
    createdAt: '2026-12-28T08:00:00.000Z',
    acceptedAt: '2026-12-28T08:05:00.000Z',
    submittedAt: '2026-12-28T10:00:00.000Z',
    lessonLog: { knowledgePoints: '函数' },
    releasedAt: '2026-12-28T11:00:00.000Z',
    confirmedAt: '2026-12-28T12:00:00.000Z'
  }, Date.now());
  assert.deepEqual(result.timeline.map(item => item.key), ['booked', 'accepted', 'receipt', 'released', 'completed']);
  assert.ok(result.timeline.every(item => item.value));
});

test('teacher rejection is audited and restores only the reserved entitlement', () => {
  const source = read('cloudfunctions/teacher/index.js');
  const start = source.indexOf("if (action === 'respondBooking')");
  const end = source.indexOf("if (action === 'submitLessonLog')", start);
  const action = source.slice(start, end);
  assert.match(action, /decision\s*===\s*'reject'/);
  assert.match(action, /teacher_reject/);
  assert.match(action, /rejectionReason/);
  assert.match(action, /acceptedAt/);
  assert.match(action, /remainingLessons/);
  assert.match(action, /trialQuota/);
  assert.match(action, /managementGiftQuota/);
});

test('all booking creation paths preserve the student submission timestamp', () => {
  const source = read('cloudfunctions/student/index.js');
  const start = source.indexOf("if (action === 'createBooking')");
  const end = source.indexOf("if (action === 'cancelBooking')", start);
  const action = source.slice(start, end);
  assert.ok((action.match(/bookedAt:\s*nowIso/g) || []).length >= 3);
});

test('student booking page refreshes countdowns and presents rejection details and timeline', () => {
  const js = read('miniprogram/pages/student/bookings/index.js');
  const wxml = read('miniprogram/pages/student/bookings/index.wxml');
  assert.match(js, /setInterval/);
  assert.match(js, /getBookingPresentation/);
  assert.match(wxml, /apologyText/);
  assert.match(wxml, /timeline/);
  assert.match(wxml, /awaiting_receipt/);
});

test('teacher booking page exposes a reasoned reject dialog', () => {
  const js = read('miniprogram/pages/teacher/bookings/index.js');
  const wxml = read('miniprogram/pages/teacher/bookings/index.wxml');
  assert.match(js, /onOpenReject/);
  assert.match(js, /onSubmitReject/);
  assert.match(wxml, /onOpenReject/);
  assert.match(wxml, /rejectReason/);
});
