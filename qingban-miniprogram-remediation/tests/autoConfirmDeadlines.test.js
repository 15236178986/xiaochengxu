const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveDeadline, isDeadlineExpired } = require('../cloudfunctions/autoConfirm/deadlines');

const HOUR = 3600000;
const submittedAt = '2026-12-26T00:00:00.000Z';

test('legacy pending review falls back to exactly 24 hours after submission', () => {
  const row = { submittedAt };
  assert.equal(resolveDeadline(row, 'reviewDeadlineAt', 24 * HOUR), Date.parse(submittedAt) + 24 * HOUR);
  assert.equal(isDeadlineExpired(row, 'reviewDeadlineAt', 24 * HOUR, Date.parse(submittedAt) + 24 * HOUR - 1), false);
  assert.equal(isDeadlineExpired(row, 'reviewDeadlineAt', 24 * HOUR, Date.parse(submittedAt) + 24 * HOUR), true);
});

test('legacy parent confirmation falls back to exactly 48 hours after submission', () => {
  const row = { submittedAt };
  assert.equal(resolveDeadline(row, 'parentDeadlineAt', 48 * HOUR), Date.parse(submittedAt) + 48 * HOUR);
  assert.equal(isDeadlineExpired(row, 'parentDeadlineAt', 48 * HOUR, Date.parse(submittedAt) + 48 * HOUR - 1), false);
  assert.equal(isDeadlineExpired(row, 'parentDeadlineAt', 48 * HOUR, Date.parse(submittedAt) + 48 * HOUR), true);
});

test('an explicit deadline takes precedence over the legacy fallback', () => {
  const row = { submittedAt, reviewDeadlineAt: '2026-12-27T12:00:00.000Z' };
  assert.equal(resolveDeadline(row, 'reviewDeadlineAt', 24 * HOUR), Date.parse(row.reviewDeadlineAt));
});

test('records without a valid explicit deadline or submission timestamp are not auto-processed', () => {
  assert.equal(resolveDeadline({}, 'reviewDeadlineAt', 24 * HOUR), null);
  assert.equal(resolveDeadline({ submittedAt: 'not-a-date' }, 'reviewDeadlineAt', 24 * HOUR), null);
  assert.equal(isDeadlineExpired({}, 'parentDeadlineAt', 48 * HOUR, Date.now()), false);
});
