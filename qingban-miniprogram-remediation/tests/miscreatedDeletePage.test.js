const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('miscreated student deletion is soft-only, blocks linked records and disables login',()=>{
  const admin=read('cloudfunctions/admin/index.js');
  const guard=read('cloudfunctions/admin/miscreatedDelete.js');
  const policy=read('cloudfunctions/auth/accessPolicy.js');
  const student=admin.slice(admin.indexOf("if (action === 'deleteMiscreatedStudent')"),admin.indexOf("if (action === 'deleteMiscreatedBooking')"));
  assert.match(student,/bookings/);
  assert.match(student,/packages/);
  assert.match(student,/status:'deleted'/);
  assert.match(student,/operationHistory/);
  assert.doesNotMatch(student,/\.remove\(/);
  assert.match(guard,/已有预约\/课程或课时包关联/);
  assert.match(policy,/user.status === 'deleted'/);
});

test('miscreated booking deletion is soft-only and rejects progressed or receipt-versioned lessons',()=>{
  const admin=read('cloudfunctions/admin/index.js');
  const guard=read('cloudfunctions/admin/miscreatedDelete.js');
  const booking=admin.slice(admin.indexOf("if (action === 'deleteMiscreatedBooking')"),admin.indexOf("if (action === 'deletePackage')"));
  assert.match(booking,/lesson_log_versions/);
  assert.match(booking,/remainingLessons:remainingBefore\+1/);
  assert.match(booking,/trialQuota:after/);
  assert.match(booking,/compTrialQuota:after/);
  assert.match(booking,/managementGiftQuota:after/);
  assert.match(booking,/status:'deleted'/);
  assert.match(booking,/operationHistory/);
  assert.doesNotMatch(booking,/\.remove\(/);
  assert.match(guard,/acceptedAt/);
  assert.match(guard,/submittedAt/);
  assert.match(guard,/versions\.length/);
});

test('deleted records are hidden from ordinary mode-filtered views and retained for audit reads',()=>{
  const demo=read('cloudfunctions/admin/demoData.js');
  const operation=read('cloudfunctions/admin/index.js');
  const student=read('cloudfunctions/student/index.js');
  assert.match(demo,/includeDeleted = false/);
  assert.match(demo,/!includeDeleted && row.status === 'deleted'/);
  assert.match(operation,/includeDeleted:true/);
  assert.match(student,/student.status === 'deleted'/);
});
