const test = require('node:test');
const assert = require('node:assert/strict');
const { getDefaultScheduledAt } = require('../miniprogram/utils/schedule');

test('default booking schedule is generated from the current date, not a stale fixed date', () => {
  const now = new Date('2026-12-27T03:30:00.000Z');
  assert.equal(getDefaultScheduledAt(now), '2026-12-28T11:00:00.000Z');
  assert.equal(getDefaultScheduledAt(new Date('2027-01-15T19:00:00.000Z')), '2027-01-17T11:00:00.000Z');
});
