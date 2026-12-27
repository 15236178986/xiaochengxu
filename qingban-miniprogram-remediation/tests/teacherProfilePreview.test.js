const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher list opens the selected teacher public profile in read-only preview', () => {
  const js = read('miniprogram/pages/admin/teachers/index.js');
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  assert.match(js, /onPreviewPublicProfile\s*\(/);
  assert.match(js, /const target = this\.data\.selected/);
  assert.match(js, /previewTeacherId\s*=\s*target\._id/);
  assert.match(wxml, /bindtap="onPreviewPublicProfile"/);
  assert.match(wxml, /预览教师展示资料/);
  assert.match(wxml, /只读预览教师公开展示资料，不允许在教师端预览中修改真实资料。/);
});

test('teacher profile route is a read-only preview with a separate edit-page entry', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile:false/);
  assert.match(js, /onEditProfile\s*\(/);
  assert.match(js, /pages\/teacher\/profile-edit\/index/);
  assert.match(wxml, /教师资料预览/);
  assert.match(wxml, /bindtap="onEditProfile"/);
  assert.match(wxml, /wx:if="\{\{!isRealAdmin\}\}"/);
  assert.doesNotMatch(wxml, /bindinput=/);
  assert.doesNotMatch(wxml, /bindtap="onSave"/);
  assert.doesNotMatch(wxml, /onChoosePortfolioImages/);
  assert.doesNotMatch(wxml, /onAddVideoLink/);
});

test('teacher updateProfile rejects administrator preview before writing any profile fields', () => {
  const source = read('cloudfunctions/teacher/index.js');
  const start = source.indexOf("if (action === 'updateProfile')");
  const end = source.indexOf("if (action === 'listStudents')", start);
  const action = source.slice(start, end);
  assert.match(action, /if \(isPreviewAdmin\)/);
  assert.match(action, /当前为管理员预览模式，仅支持查看/);
  assert.doesNotMatch(action, /previewProfileEdit/);
  assert.doesNotMatch(action, /admin_preview_update_public_profile/);
  assert.doesNotMatch(action, /profileEditHistory/);
});
