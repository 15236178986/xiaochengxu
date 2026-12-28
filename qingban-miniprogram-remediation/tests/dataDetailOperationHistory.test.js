const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('student and teacher detail panels expose operation history with recorded before/after values',()=>{
  const studentPage=read('miniprogram/pages/admin/data-center/index.wxml');
  const teacherPage=read('miniprogram/pages/admin/teachers/index.wxml');
  const studentData=read('cloudfunctions/admin/studentPanelData.js');
  const teacherData=read('cloudfunctions/admin/teacherPanelData.js');
  assert.match(studentData,/accountOperationHistory/);
  assert.match(studentPage,/studentDetail\.accountOperationHistory/);
  assert.match(studentPage,/remainingBefore/);
  assert.match(studentPage,/item\.operationHistory/);
  assert.match(teacherData,/teacherGiftHistory/);
  assert.match(teacherPage,/teacherPanelData\.operationHistory/);
  assert.match(teacherPage,/statusBefore/);
  assert.match(teacherPage,/item\.operationHistory/);
});
