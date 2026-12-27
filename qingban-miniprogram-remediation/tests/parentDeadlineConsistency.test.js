const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getParentDeadlineMs, isParentConfirmAvailable } = require('../miniprogram/utils/parentDeadline');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('explicit parentDeadlineAt takes precedence over release and submission timestamps', () => {
  const record = {
    parentDeadlineAt: '2026-12-29T12:00:00.000Z',
    releasedAt: '2026-12-26T12:00:00.000Z',
    submittedAt: '2026-12-25T00:00:00.000Z'
  };
  assert.equal(getParentDeadlineMs(record), Date.parse(record.parentDeadlineAt));
});

test('legacy parent confirmation deadline is 48 hours after release', () => {
  const record = {
    submittedAt: '2026-12-25T00:00:00.000Z',
    releasedAt: '2026-12-26T12:00:00.000Z'
  };
  assert.equal(getParentDeadlineMs(record), Date.parse(record.releasedAt) + 48 * 60 * 60 * 1000);
});

test('legacy records without release timestamp fall back to submission timestamp', () => {
  const record = { submittedAt: '2026-12-25T00:00:00.000Z' };
  assert.equal(getParentDeadlineMs(record), Date.parse(record.submittedAt) + 48 * 60 * 60 * 1000);
});

test('invalid or missing timestamps fail closed', () => {
  assert.equal(getParentDeadlineMs({}), null);
  assert.equal(getParentDeadlineMs({ releasedAt: 'bad-date', submittedAt: 'bad-date' }), null);
  assert.equal(getParentDeadlineMs({ parentDeadlineAt: 'bad-date', submittedAt: '2026-12-25T00:00:00.000Z' }), null);
});

test('manual parent confirmation closes exactly at the deadline and only for pending statuses', () => {
  const deadline = Date.parse('2026-12-28T12:00:00.000Z');
  const record = { status: 'pending_parent_confirm', parentDeadlineAt: new Date(deadline).toISOString() };
  assert.equal(isParentConfirmAvailable(record, deadline - 1), true);
  assert.equal(isParentConfirmAvailable(record, deadline), false);
  assert.equal(isParentConfirmAvailable({ ...record, status: 'completed' }, deadline - 1), false);
});

test('student and admin booking pages use the shared deadline helper', () => {
  const student = read('miniprogram/pages/student/bookings/index.js');
  const admin = read('miniprogram/pages/admin/bookings/index.js');
  assert.match(student, /getParentDeadlineMs\(b\)/);
  assert.match(admin, /getParentDeadlineMs\(b\)/);
  assert.match(student, /isParentConfirmAvailable\(b,\s*now\)/);
  assert.match(student, /isParentConfirmAvailable\(booking,\s*Date\.now\(\)\)/);
  const wxml = read('miniprogram/pages/student/bookings/index.wxml');
  assert.match(wxml, /item\.canConfirm/);
});
