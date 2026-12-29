const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('student management has an independent list entry and three separate detail routes',()=>{
 const app=JSON.parse(read('miniprogram/app.json'));
 const dashboard=read('miniprogram/pages/admin/dashboard/index.wxml');
 const page=read('miniprogram/pages/admin/students/index.js');
 for(const route of ['pages/admin/students/index','pages/admin/students/profile/index','pages/admin/students/courses/index','pages/admin/students/bookings/index'])assert.ok(app.pages.includes(route));
 assert.match(dashboard,/data-url="\/pages\/admin\/students\/index" bindtap="goNav">学生/);
 assert.match(page,/getStudentManagementList/);
 assert.match(page,/getStudentPanelData/);
 assert.match(page,/pages\/admin\/students\/profile\/index/);
 assert.match(page,/pages\/admin\/students\/courses\/index/);
 assert.match(page,/pages\/admin\/students\/bookings\/index/);
});

test('student management list is filtered by server-selected data mode and supports search, status and sorting',()=>{
 const admin=read('cloudfunctions/admin/index.js');
 const builder=read('cloudfunctions/admin/dataCenter.js');
 const page=read('miniprogram/pages/admin/students/index.js');
 assert.match(admin,/action === 'getStudentManagementList'/);
 assert.match(admin,/demoData\.filterDataForMode/);
 assert.match(admin,/event\.status/);
 assert.match(admin,/event\.sort/);
 assert.match(admin,/requestId && history\.find/);
 assert.match(builder,/associatedTeacherCount/);
 assert.match(builder,/pendingComplaintCount/);
 assert.match(page,/adjustStudentQuota/);
 assert.match(page,/adjustCompTrialQuota/);
 assert.match(page,/adjustManagementGiftQuota/);
});

test('student tertiary pages expose profile, course/package, booking and independent complaint records',()=>{
 const profile=read('miniprogram/pages/admin/students/profile/index.wxml');
 const courses=read('miniprogram/pages/admin/students/courses/index.wxml');
 const bookings=read('miniprogram/pages/admin/students/bookings/index.wxml');
 assert.match(profile,/学生资料卡/);
 assert.match(profile,/teacherRelations/);
 assert.match(courses,/课时包/);
 assert.match(courses,/operationHistory/);
 assert.match(bookings,/约课与投诉记录/);
 assert.match(bookings,/complaintRecords/);
});


test('student course page can assign a package or append to the existing active package',()=>{
 const page=read('miniprogram/pages/admin/students/courses/index.js');
 const wxml=read('miniprogram/pages/admin/students/courses/index.wxml');
 const admin=read('cloudfunctions/admin/index.js');
 assert.match(page,/action:'assignOrRenewPackage',studentId/);
 assert.match(page,/action:'assignOrRenewPackage',packageId/);
 assert.match(wxml,/新建正课课时包/);
 assert.match(wxml,/追加录/);
 assert.match(admin,/assertNoActivePackageDuplicate/);
 assert.match(admin,/assertPackageCanReceiveRenewal/);
});
