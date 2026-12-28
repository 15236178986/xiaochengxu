const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('student backend toggles favorites transactionally and isolates my teachers by mode',()=>{
  const backend=read('cloudfunctions/student/index.js');
  assert.match(backend,/action === 'toggleFavoriteTeacher'/);
  assert.match(backend,/assertStudentForMode\(tx, student\.\_id, mode\)/);
  assert.match(backend,/assertPublicTeacherForMode\(tx, teacherId, mode\)/);
  assert.match(backend,/favoriteTeacherIds:next\.favoriteTeacherIds/);
  assert.match(backend,/action === 'listMyTeachers'/);
  assert.match(backend,/filterOwnedTeachersForMode\(allTeachers,allUsers,mode\)/);
  assert.match(backend,/availabilityLabel/);
  assert.match(backend,/真实数据管理员预览仅支持查看/);
  assert.match(backend,/t\.status !== 'off' && t\.status !== 'voided' && t\.status !== 'deleted'/);
});

test('teacher plaza and detail pages expose favorite controls and protect unavailable teachers',()=>{
  const plaza=read('miniprogram/pages/student/index/index.wxml');
  const plazaJs=read('miniprogram/pages/student/index/index.js');
  const card=read('miniprogram/components/cover-card/index.wxml');
  const detail=read('miniprogram/pages/student/detail/index.wxml');
  const detailJs=read('miniprogram/pages/student/detail/index.js');
  assert.match(plaza,/bind:favorite="onToggleFavorite"/);
  assert.match(plazaJs,/action:'toggleFavoriteTeacher'/);
  assert.match(card,/onToggleFavorite/);
  assert.match(detail,/teacher\.isFavorite/);
  assert.match(detail,/wx:if="{{canBook}}"/);
  assert.match(detailJs,/if\(!this\.data\.canBook\)/);
});

test('my teachers page is registered and package navigation remains separate',()=>{
  const app=JSON.parse(read('miniprogram/app.json'));
  const myPage=read('miniprogram/pages/student/my-teachers/index.wxml');
  const myJs=read('miniprogram/pages/student/my-teachers/index.js');
  const packages=read('miniprogram/pages/student/packages/index.wxml');
  const bookings=read('miniprogram/pages/student/bookings/index.wxml');
  assert.ok(app.pages.includes('pages/student/my-teachers/index'));
  assert.match(myJs,/action:'listMyTeachers'/);
  assert.match(myJs,/action:'toggleFavoriteTeacher'/);
  assert.match(myPage,/移出我的老师|bind:favorite/);
  assert.match(packages,/我的课时包/);
  assert.match(bookings,/pages\/student\/my-teachers\/index/);
});
