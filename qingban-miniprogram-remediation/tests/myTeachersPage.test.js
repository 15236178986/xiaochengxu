const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('teacher plaza cards expose trial booking, selection/cancel-selection and favorite actions',()=>{
  const card=read('miniprogram/components/cover-card/index.wxml');
  const component=read('miniprogram/components/cover-card/index.js');
  const plaza=read('miniprogram/pages/student/index/index.js');
  const plazaWxml=read('miniprogram/pages/student/index/index.wxml');
  const detail=read('miniprogram/pages/student/detail/index.js');
  const detailWxml=read('miniprogram/pages/student/detail/index.wxml');
  assert.match(card,/约试听课/);
  assert.match(card,/选择老师/);
  assert.match(card,/取消选择/);
  assert.match(card,/收藏/);
  assert.match(component,/triggerEvent\('booktrial'/);
  assert.match(component,/clearselection/);
  assert.match(plaza,/action:'selectTeacher'/);
  assert.match(plaza,/action:'clearSelectedTeacher'/);
  assert.match(plaza,/action:'toggleFavoriteTeacher'/);
  assert.match(plazaWxml,/bind:booktrial/);
  assert.match(plazaWxml,/bind:clearselection/);
  assert.match(plazaWxml,/canWriteActions/);
  assert.match(card,/teacher.canBook !== false \|\| teacher.isSelected/);
  assert.match(detailWxml,/canBook && !isSelected/);
  assert.match(detail,/requestedBookingType/);
  assert.match(detail,/canBook:res\.canBook!==false/);
  assert.match(detailWxml,/wx:if="\{\{canBook && canWriteStudentActions\}\}"/);
  assert.match(detailWxml,/wx:elif="\{\{canBook && !canWriteStudentActions\}\}"/);
  assert.match(detail,/该老师当前暂不可预约/);
});

test('My Teachers page is registered and displays selected/favorite teachers, videos, slots and package summaries',()=>{
  const app=JSON.parse(read('miniprogram/app.json'));
  const page=read('miniprogram/pages/student/my-teachers/index.js');
  const wxml=read('miniprogram/pages/student/my-teachers/index.wxml');
  const plaza=read('miniprogram/pages/student/index/index.wxml');
  assert.ok(app.pages.includes('pages/student/my-teachers/index'));
  assert.match(page,/action:'listMyTeachers'/);
  assert.match(page,/action:'clearSelectedTeacher'/);
  assert.match(wxml,/item\.availableSlots/);
  assert.match(wxml,/item\.availabilityLabel/);
  assert.match(wxml,/item\.portfolioVideos/);
  assert.match(wxml,/item\.packages/);
  assert.match(wxml,/当前选择/);
  assert.match(wxml,/已收藏/);
  assert.match(plaza,/pages\/student\/my-teachers\/index/);
});

test('backend persists teacher selection and favorites in the mode-scoped student record with audit history',()=>{
  const student=read('cloudfunctions/student/index.js');
  const auth=read('cloudfunctions/auth/index.js');
  const operation=read('cloudfunctions/admin/operationLog.js');
  assert.match(student,/action === 'listMyTeachers'/);
  assert.match(student,/action === 'toggleFavoriteTeacher'/);
  assert.match(student,/action === 'selectTeacher'/);
  assert.match(student,/action === 'clearSelectedTeacher'/);
  assert.match(student,/favoriteTeacherIdsBefore/);
  assert.match(student,/selectedTeacherIdBefore/);
  assert.match(student,/selectedTeacherIdsBefore/);
  assert.match(auth,/newUser\.favoriteTeacherIds = \[\]/);
  assert.match(auth,/newUser\.selectedTeacherIds = \[\]/);
  assert.match(operation,/student_favorite_teacher:'收藏教师'/);
  assert.match(operation,/student_select_teacher:'选择教师'/);
});

test('admin student detail shows selected/favorite teacher relationships and their status',()=>{
  const page=read('miniprogram/pages/admin/data-center/index.wxml');
  const detail=read('cloudfunctions/admin/studentPanelData.js');
  assert.match(detail,/teacherRelations/);
  assert.match(page,/studentDetail\.teacherRelations/);
  assert.match(page,/已选择/);
  assert.match(page,/已收藏/);
});

test('all student pages expose the same four destinations in bottom navigation',()=>{
  const pages=[
    read('miniprogram/pages/student/index/index.wxml'),
    read('miniprogram/pages/student/my-teachers/index.wxml'),
    read('miniprogram/pages/student/packages/index.wxml'),
    read('miniprogram/pages/student/bookings/index.wxml')
  ];
  for(const page of pages){
    assert.match(page,/pages\/student\/index\/index/);
    assert.match(page,/pages\/student\/my-teachers\/index/);
    assert.match(page,/pages\/student\/packages\/index/);
    assert.match(page,/pages\/student\/bookings\/index/);
  }
});
