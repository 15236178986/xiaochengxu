const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('each admin teacher card exposes management, data and profile entry points', () => {
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  for (const panel of ['management','data','profile']) {
    assert.ok(wxml.includes('data-panel="'+panel+'"'), 'missing teacher panel: '+panel);
  }
  assert.match(wxml, /catchtap="onOpenTeacherPanel"/);
});

test('teacher data and profile panels are separate from the existing management panel', () => {
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  const js = read('miniprogram/pages/admin/teachers/index.js');
  assert.match(wxml, /activePanel === 'management'/);
  assert.match(wxml, /activePanel === 'data'/);
  assert.match(wxml, /activePanel === 'profile'/);
  assert.match(js, /loadTeacherPanelData/);
  assert.match(js, /loadTeacherProfileMedia/);
  assert.match(js, /onCopyProfileVideo/);
});

test('teacher data endpoint uses the selected real/demo dataset and aggregates teacher records', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const model = read('cloudfunctions/admin/teacherPanelData.js');
  assert.match(admin, /action === 'getTeacherPanelData'/);
  assert.match(admin, /demoData\.filterDataForMode/);
  assert.match(admin, /buildTeacherPanelData/);
  assert.match(model, /completedBookings/);
  assert.match(model, /remainingLessons/);
  assert.match(model, /studentCount/);
  assert.match(model, /recentBookings/);
});
