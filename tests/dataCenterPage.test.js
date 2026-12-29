'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin data page wires all four categories to detail, student/teacher records and XLSX export', () => {
  const js = read('miniprogram/pages/admin/data/index.js');
  const wxml = read('miniprogram/pages/admin/data/index.wxml');
  const app = JSON.parse(read('miniprogram/app.json'));
  for (const key of ['studentOrders', 'teacherOrders', 'studentCourses', 'teacherCourses']) {
    assert.ok(js.includes("key: '" + key + "'"));
  }
  assert.ok(app.pages.includes('pages/admin/data/index'));
  for (const label of ['学生订单', '教师订单', '学生课程', '教师课程']) assert.ok(js.includes("label: '" + label + "'"));
  assert.ok(js.includes("action: 'getDataCenter'"));
  assert.ok(js.includes("action: 'getBookingDetail'"));
  assert.ok(js.includes("action: 'getStudentPanelData'"));
  assert.ok(js.includes("action: 'exportDataCenterXlsx'"));
  assert.ok(js.includes('onOpenTeacherManagement'));
  assert.ok(js.includes('onOpenTeacherData'));
  assert.ok(js.includes('onOpenTeacherProfile'));
  assert.match(wxml, /查看完整详情/);
  assert.match(wxml, /导出当前分类 Excel/);
  assert.match(wxml, /管理真实业务数据/);
});

test('data mode switching remains separate from the real-data management page', () => {
  const dataPage = read('miniprogram/pages/admin/data/index.js');
  const previewPage = read('miniprogram/pages/admin/preview/index.js');
  const previewWxml = read('miniprogram/pages/admin/preview/index.wxml');
  assert.ok(!dataPage.includes('setDataMode('));
  assert.ok(previewPage.includes('setDataMode(next)'));
  assert.ok(previewPage.includes('switchViewRole(targetRole)'));
  assert.match(previewWxml, /切换到真实数据/);
  assert.match(previewWxml, /切换到演示数据/);
  assert.match(previewWxml, /教师端/);
  assert.match(previewWxml, /学生端/);
});

test('teacher management and student detail actions use existing dedicated detail pages', () => {
  const dataPage = read('miniprogram/pages/admin/data/index.js');
  const teachersPage = read('miniprogram/pages/admin/teachers/index.js');
  assert.ok(dataPage.includes('/pages/admin/teachers/index?teacherId='));
  assert.ok(dataPage.includes('/pages/admin/teacher-courses/index?id='));
  assert.ok(dataPage.includes('/pages/admin/teacher-profile/index?id='));
  assert.ok(dataPage.includes('/pages/admin/student-profile/index?id='));
  assert.ok(dataPage.includes('/pages/admin/student-packages/index?id='));
  assert.ok(dataPage.includes('/pages/admin/student-bookings/index?id='));
  assert.ok(teachersPage.includes('deepLinkTeacherId'));
});
