const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher preview exposes the same public profile editor and save controls', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile/);
  assert.match(js, /previewProfileEdit\s*:\s*true/);
  assert.match(wxml, /canEditProfile/);
  assert.match(wxml, /bindtap="onSave"/);
  assert.match(wxml, /bindtap="onChoosePortfolioImages"/);
  assert.match(wxml, /bindtap="onAddVideoLink"/);
  assert.match(wxml, /管理员预览编辑模式/);
  assert.doesNotMatch(wxml, /wx:if="{{!isRealAdmin}}"/);
});

test('teacher preview update is narrowly authorized and writes an admin audit trail', () => {
  const backend = read('cloudfunctions/teacher/index.js');
  const start = backend.indexOf("if (action === 'updateProfile')");
  const end = backend.indexOf("if (action === 'listStudents')", start);
  const block = backend.slice(start, end);
  assert.match(block, /previewProfileEdit/);
  assert.match(block, /profileEditHistory/);
  assert.match(block, /user\._id/);
  assert.match(block, /isPreviewAdmin/);
  assert.match(block, /updateData/);
});
