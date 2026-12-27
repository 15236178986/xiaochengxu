const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('teacher receipt editor is offered only for confirmed or revision-required bookings', () => {
  const wxml = read('miniprogram/pages/teacher/bookings/index.wxml');
  const button = wxml.match(/<button\b[^>]*bindtap="onOpenLog"[^>]*>/);
  assert.ok(button, 'receipt editor button must exist');
  assert.match(button[0], /item\.status === 'confirmed'/);
  assert.match(button[0], /item\.status === 'revision_required'/);
  assert.doesNotMatch(button[0], /pending_review|pending_parent_confirm|pending_confirm/);
});

test('teacher receipt editor handler rejects calls for non-editable booking states', () => {
  const source = read('miniprogram/pages/teacher/bookings/index.js');
  const start = source.indexOf('onOpenLog(e)');
  const end = source.indexOf('onOpenCourtesy()', start);
  assert.ok(start >= 0 && end > start, 'onOpenLog handler must exist');
  const handler = source.slice(start, end);
  assert.match(handler, /confirmed/);
  assert.match(handler, /revision_required/);
  assert.match(handler, /当前状态不可提交或修改回执/);

  const submitStart = source.indexOf('async onSubmitLog()');
  const submitEnd = source.indexOf('goNav(', submitStart);
  assert.ok(submitStart >= 0 && submitEnd > submitStart, 'onSubmitLog handler must exist');
  assert.match(source.slice(submitStart, submitEnd), /当前状态不可提交或修改回执/);
});
