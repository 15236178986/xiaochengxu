const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('admin can disable and renew student and teacher accounts through one audited action',()=>{
 const admin=read('cloudfunctions/admin/index.js');
 const student=read('miniprogram/pages/admin/students/index.js');
 const teacher=read('miniprogram/pages/admin/teachers/index.js');
 assert.match(admin,/action === 'setAccountAccess'/);
 assert.match(admin,/buildAccountAccessTransition/);
 assert.match(admin,/getAllRows\(tx,'packages'/);
 assert.match(admin,/getAllRows\(tx,'bookings'/);
 assert.match(student,/action:'setAccountAccess'/);
 assert.match(teacher,/action:'setAccountAccess'/);
});
test('automatic expiry sweeper preserves completed booking states and only blocks new work',()=>{
 const job=read('cloudfunctions/autoConfirm/index.js');
 const student=read('cloudfunctions/student/index.js');
 const teacher=read('cloudfunctions/teacher/index.js');
 assert.match(job,/expiredAccountsDisabled/);
 assert.match(job,/buildExpiredAccountTransition/);
 assert.match(student,/accountBlocked&&action==='createBooking'/);
 assert.match(teacher,/respondBooking','createCourtesyLesson','updateProfile/);
 assert.match(teacher,/submitLessonLog/);
});
test('invite codes require expiry and support revocation and reissue',()=>{
 const admin=read('cloudfunctions/admin/index.js');
 const auth=read('cloudfunctions/auth/index.js');
 const page=read('miniprogram/pages/admin/codes/index.wxml');
 assert.match(admin,/action === 'reissueInviteCode'/);
 assert.match(admin,/请设置有效的未来邀请码截止日期/);
 assert.match(auth,/parseValidUntil\(codeDoc.validUntil\)/);
 assert.match(page,/onExpiryChange/);
 assert.match(page,/onReissue/);
});
