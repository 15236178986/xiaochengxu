const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher list preview opens the selected teacher profile editor', () => {
  const js = read('miniprogram/pages/admin/teachers/index.js');
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  assert.match(js, /onEditPublicProfile\s*\(/);
  assert.match(js, /const target = this\.data\.selected/);
  assert.match(js, /previewTeacherId\s*=\s*target\._id/);
  assert.match(wxml, /bindtap="onEditPublicProfile"/);
  assert.match(wxml, /编辑教师展示资料/);
});

test('teacher profile preview visibly exposes editable public fields and save action', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile:\s*true/);
  assert.match(js, /previewProfileEdit:\s*this\.data\.isRealAdmin\s*===\s*true/);
  assert.match(wxml, /管理员预览编辑模式/);
  assert.match(wxml, /bindinput="onInput"/);
  assert.match(wxml, /添加形象图片/);
  assert.match(wxml, /多条授课视频/);
  assert.match(wxml, /保存并更新名片/);
});

test('admin preview profile save is restricted to public fields and audited', () => {
  const source = read('cloudfunctions/teacher/index.js');
  const start = source.indexOf("if (action === 'updateProfile')");
  const end = source.indexOf("if (action === 'listStudents')", start);
  const action = source.slice(start, end);
  assert.match(action, /isPreviewAdmin && event\.previewProfileEdit !== true/);
  assert.match(action, /admin_preview_update_public_profile/);
  assert.match(action, /profileEditHistory/);
  assert.doesNotMatch(action, /teacherGiftQuota\s*:/);
  assert.doesNotMatch(action, /internalGrade\s*:/);
});
