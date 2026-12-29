const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('student complaint form is available from a concrete booking and submits booking id only',()=>{
  const page=read('miniprogram/pages/student/bookings/index.js');
  const wxml=read('miniprogram/pages/student/bookings/index.wxml');
  assert.match(wxml,/data-id="{{item\._id}}" bindtap="onOpenComplaint"/);
  assert.match(wxml,/关联课程：{{complaintBookingTitle}}/);
  assert.match(wxml,/投诉将自动绑定本条约课记录及其教师/);
  assert.match(page,/action:'createComplaint',bookingId:this\.data\.complaintBookingId/);
  assert.doesNotMatch(page,/createComplaint[^\n]*teacherId:/);
});

test('admin complaint page is registered and supports list, search, processing and resolution',()=>{
  const app=JSON.parse(read('miniprogram/app.json'));
  const page=read('miniprogram/pages/admin/complaints/index.js');
  const wxml=read('miniprogram/pages/admin/complaints/index.wxml');
  const admin=read('cloudfunctions/admin/index.js');
  assert.ok(app.pages.includes('pages/admin/complaints/index'));
  assert.match(page,/action:'listComplaints'/);
  assert.match(page,/action:'updateComplaint'/);
  assert.match(wxml,/标记处理中/);
  assert.match(wxml,/标记已处理/);
  assert.match(wxml,/导出当前投诉表 Excel/);
  assert.match(page,/action:'exportComplaintsXlsx'/);
  assert.match(admin,/action === 'listComplaints'/);
  assert.match(admin,/action === 'updateComplaint'/);
  assert.match(admin,/action === 'exportComplaintsXlsx'/);
  assert.match(admin,/buildComplaintWorkbookBuffer\(rows,require\('xlsx'\)\)/);
});

test('complaint records are included in student data center details and operation log',()=>{
  const admin=read('cloudfunctions/admin/index.js');
  const data=read('cloudfunctions/admin/dataCenter.js');
  const panel=read('cloudfunctions/admin/studentPanelData.js');
  const log=read('cloudfunctions/admin/operationLog.js');
  assert.match(admin,/getAllRows\(db,'complaints'\)/);
  assert.match(admin,/complaints:complaintRows/);
  assert.match(data,/complaintsByStudent/);
  assert.match(panel,/complaintRecords=\[\.\.\.legacyComplaints/);
  assert.match(log,/collection:'complaints'/);
  assert.match(log,/student_submit_complaint/);
});

test('complaint read and write endpoints validate mode and the exact student-booking-teacher relationship',()=>{
  const student=read('cloudfunctions/student/index.js');
  const helper=read('cloudfunctions/student/complaintFlow.js');
  assert.match(student,/action === 'createComplaint'/);
  assert.match(student,/assertStudentForMode\(tx, student\._id, mode\)/);
  assert.match(student,/assertTeacherForMode\(tx, booking\.teacherId, mode\)/);
  assert.match(student,/tx\.collection\('complaints'\)\.add/);
  assert.match(student,/complaints:safeRows\.map/);
  assert.match(student,/resolutionNote:row\.resolutionNote/);
  assert.match(helper,/booking\.studentId !== student\._id/);
  assert.match(helper,/teacher._id !== booking.teacherId/);
  assert.match(helper,/dataOrigin === 'demo'/);
  assert.match(helper,/dataOrigin === 'real'/);
});
