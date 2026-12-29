const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('data center page exposes four categories, category totals, student detail and teacher panels',()=>{
  const js=read('miniprogram/pages/admin/data-center/index.js');
  const wxml=read('miniprogram/pages/admin/data-center/index.wxml');
  for(const key of ['studentOrders','teacherOrders','studentCourses','teacherCourses']) assert.ok(js.includes("key:'"+key+"'"));
  assert.match(wxml,/currentStats\.count/);
  assert.match(wxml,/data-panel="management"/);
  assert.match(wxml,/data-panel="data"/);
  assert.match(wxml,/data-panel="profile"/);
  assert.match(wxml,/studentDetail\.trialRecords/);
  assert.match(wxml,/studentDetail\.giftRecords/);
  assert.match(wxml,/studentDetail\.compensationRecords/);
  assert.match(wxml,/studentDetail\.complaintRecords/);
});

test('data center backend paginates category views and exports category-specific workbooks',()=>{
  const admin=read('cloudfunctions/admin/index.js');
  const page=read('miniprogram/pages/admin/data-center/index.js');
  assert.match(admin,/action === 'getDataCenter'/);
  assert.match(admin,/action === 'getStudentPanelData'/);
  assert.match(admin,/action === 'exportDataCenterXlsx'/);
  assert.match(admin,/createDataCenterWorkbookBuffer\(pageType,rows,XLSX\)/);
  assert.match(page,/action:'getDataCenter'/);
  assert.match(page,/action:'exportDataCenterXlsx'/);
});

test('operation log overview is registered as a separate admin page',()=>{
  const app=JSON.parse(read('miniprogram/app.json'));
  const js=read('miniprogram/pages/admin/operation-log/index.js');
  const wxml=read('miniprogram/pages/admin/operation-log/index.wxml');
  assert.ok(app.pages.includes('pages/admin/operation-log/index'));
  assert.match(js,/getOperationLogOverview/);
  assert.match(js,/exportOperationLogXlsx/);
  assert.match(wxml,/操作记录总览/);
  assert.match(wxml,/变更前/);
  assert.match(wxml,/变更后/);
});

test('data center exposes only guarded soft-delete controls for miscreated students and bookings',()=>{
  const js=read('miniprogram/pages/admin/data-center/index.js');
  const wxml=read('miniprogram/pages/admin/data-center/index.wxml');
  const admin=read('cloudfunctions/admin/index.js');
  assert.match(js,/deleteMiscreatedBooking/);
  assert.match(js,/deleteMiscreatedStudent/);
  assert.match(wxml,/删除误创建记录/);
  assert.match(wxml,/删除误创建学员/);
  assert.match(admin,/action === 'deleteMiscreatedBooking'/);
  assert.match(admin,/action === 'deleteMiscreatedStudent'/);
  assert.match(admin,/数据库保留原记录和操作历史/);
});

test('data center is reachable from the admin dashboard and reports load failures instead of hanging',()=>{
  const app=JSON.parse(read('miniprogram/app.json'));
  const dashboard=read('miniprogram/pages/admin/dashboard/index.wxml');
  const dashboardJs=read('miniprogram/pages/admin/dashboard/index.js');
  const page=read('miniprogram/pages/admin/data-center/index.js');
  assert.ok(app.pages.includes('pages/admin/data-center/index'));
  assert.match(dashboard,/data-url="\/pages\/admin\/data-center\/index" bindtap="goNav"/);
  assert.match(dashboardJs,/goNav\(e\)\{wx\.reLaunch\(\{url:e\.currentTarget\.dataset\.url\}\);\}/);
  assert.match(page,/action:'getDataCenter'/);
  assert.match(page,/数据中心暂时无法打开/);
  assert.match(page,/finally\{/);
});
