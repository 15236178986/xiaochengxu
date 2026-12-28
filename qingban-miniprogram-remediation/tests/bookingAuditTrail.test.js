const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const block = (source, start, end) => {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing source block: ${start}`);
  return source.slice(from, to);
};

test('teacher package close request preserves a package operation record', () => {
  const source = read('cloudfunctions/teacher/index.js');
  const action = block(source, "if (action === 'requestClosePackage')", "if (action === 'listBookings')");
  assert.match(action, /operationHistory:/, 'teacher close request must be auditable');
  assert.match(action, /teacher_request_close/, 'close request must have a distinct action code');
});

test('teacher accept and reschedule actions are recorded on the booking', () => {
  const source = read('cloudfunctions/teacher/index.js');
  const action = block(source, "if (action === 'respondBooking')", "if (action === 'submitLessonLog')");
  assert.match(action, /teacher_accept/, 'accept action must be recorded');
  assert.match(action, /teacher_reschedule/, 'reschedule action must be recorded');
  assert.match(action, /fromStatus:\s*b\.status/, 'booking history must preserve the prior state');
});

test('trial booking records both booking creation and quota consumption', () => {
  const source = read('cloudfunctions/student/index.js');
  const action = block(source, "if (type === 'trial')", "if (type === 'management_gift')");
  assert.match(action, /action:\s*'student_book_trial'/, 'trial booking must have an operation record');
  assert.match(action, /trialQuotaHistory:/, 'trial quota consumption must be auditable');
});

test('management gift booking records its non-cash quota consumption', () => {
  const source = read('cloudfunctions/student/index.js');
  const action = block(source, "if (type === 'management_gift')", "if (type === 'formal')");
  assert.match(action, /action:\s*'student_book_management_gift'/, 'management gift booking must be recorded');
  assert.match(action, /managementGiftHistory:/, 'management gift quota consumption must be auditable');
});

test('formal booking records package reservation and booking creation', () => {
  const source = read('cloudfunctions/student/index.js');
  const action = block(source, "if (type === 'formal')", "return { ok: false, message: '不支持的预约类型' }");
  assert.match(action, /action:\s*'student_reserve_formal'/, 'package reservation must be recorded');
  assert.match(action, /action:\s*'student_book_formal'/, 'formal booking creation must be recorded');
});


test('administrator void refunds every nonformal quota with a matching audit history', () => {
  const source = read('cloudfunctions/admin/lessonFlow.js');
  const action = block(source, 'async function voidLesson(', 'async function correctCompleted(');
  for (const field of ['trialQuotaHistory', 'compTrialQuotaHistory', 'managementGiftHistory', 'teacherGiftHistory']) {
    assert.ok(action.includes(field), field + ' must record administrator void refunds');
  }
  for (const code of ['admin_void_trial', 'admin_void_comp_trial', 'admin_void_management_gift', 'admin_void_teacher_gift']) {
    assert.ok(action.includes(code), code + ' must identify the refund source');
  }
});
