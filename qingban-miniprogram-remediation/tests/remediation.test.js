const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const has=(s,r,m)=>assert.ok(r.test(s),m);const lacks=(s,r,m)=>assert.ok(!r.test(s),m);
test('admin teacher details open in a modal',()=>{const w=read('miniprogram/pages/admin/teachers/index.wxml');has(w,/detailModalVisible/,'modal visibility state missing');has(w,/modal-mask/,'modal mask missing');lacks(w,/<view class="card card-mint" wx:if="\{\{selected\}\}">/,'detail must not append below list');});
test('teacher gift quota is a grouped card with history',()=>{const w=read('miniprogram/pages/admin/teachers/index.wxml');has(w,/赠课额度管理/,'quota card missing');has(w,/teacherGiftHistory/,'grant history missing');});
test('course export opens an xlsx file, not clipboard text',()=>{const j=read('miniprogram/pages/admin/dashboard/index.js');const w=read('miniprogram/pages/admin/dashboard/index.wxml');has(j,/exportXlsx/,'xlsx action missing');has(j,/openDocument/,'openDocument missing');lacks(j,/setClipboardData\(\{data:r\.csv/,'clipboard CSV export remains');has(w,/导出课程记录 Excel/,'Excel export label missing');});
test('teacher profile supports multiple images and videos',()=>{const j=read('miniprogram/pages/teacher/profile/index.js');const w=read('miniprogram/pages/teacher/profile/index.wxml');has(j,/portfolioVideos/,'video portfolio state missing');has(j,/portfolioImages/,'image portfolio state missing');has(w,/portfolioVideos/,'video editor missing');has(w,/portfolioImages/,'image editor missing');});
test('student detail renders a multi-video portfolio',()=>{const a=read('cloudfunctions/student/index.js');const isolation=read('cloudfunctions/student/dataIsolation.js');const serializer=read('cloudfunctions/student/teacherProfileSerializer.js');const j=read('miniprogram/pages/student/detail/index.js');const w=read('miniprogram/pages/student/detail/index.wxml');has(a,/sanitizeTeacher\(teacher\)/,'teacher list must use the public serializer');has(a,/teacher:\s*sanitizeTeacher\(t\)/,'teacher detail must use the public serializer');has(serializer,/portfolioVideos/,'public API serializer must include multi-video data');has(j,/portfolioVideos/,'student page video state missing');has(w,/portfolioVideos/,'student video cards missing');assert.ok(w.includes('<video wx:if="{{selectedVideo.playable}}"'), 'student video cards must open an in-app player for supported files');has(j,/getPortfolioVideos\(res\.teacher\)/,'student detail must adapt legacy single-video fields returned by older backends');has(j,/getTempFileURL/,'cloud video file IDs must be converted to temporary HTTPS URLs before playback');});
test('all seed collections mark examples',()=>{for(const f of ['users','teachers','packages','bookings','invite_codes','teacher_internal']){const rows=JSON.parse(read(`db-init/${f}.json`));assert.ok(rows.length>0,`${f} should have sample rows`);assert.ok(rows.every(x=>x.isDemo===true&&x.dataOrigin==='demo'),`${f} sample rows must be marked`);}});
test('admin dashboard excludes examples and exposes demo management',()=>{const a=read('cloudfunctions/admin/index.js');const p=read('miniprogram/pages/admin/dashboard/index.wxml');has(a,/isDemoRecord/,'demo filter missing');has(a,/realBookings/,'real booking list missing');has(a,/listDemoData/,'demo list action missing');has(p,/示例数据管理/,'admin demo manager entry missing');});
test('demo manager supports listing and safe deletion',()=>{const a=read('cloudfunctions/admin/demoData.js');has(a,/tagKnownDemoRecords/,'known seed migration missing');has(a,/真实课程/,'real booking guard missing');has(a,/删除全部示例|deleteAll/,'safe delete missing');});

test('every JavaScript source and patch script parses', () => {
  const { spawnSync } = require('node:child_process');
  const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['node_modules', '.git'].includes(entry.name) ? [] : walk(rel);
    return entry.isFile() && entry.name.endsWith('.js') ? [rel] : [];
  });
  const files = walk('.');
  const failures = files.map(file => ({ file, result: spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' }) }))
    .filter(x => x.result.status !== 0)
    .map(x => `${x.file}: ${x.result.stderr.trim()}`);
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('teacher detail modal has bounded scrolling layout and unique handlers', () => {
  const j = read('miniprogram/pages/admin/teachers/index.js');
  const css = read('miniprogram/pages/admin/teachers/index.wxss');
  has(css, /teacher-detail-sheet[\s\S]*max-height/, 'detail modal needs a viewport height limit');
  has(css, /teacher-detail-scroll[\s\S]*overflow-y:\s*auto/, 'detail body needs independent vertical scrolling');
  assert.equal((j.match(/^\s*detailModalVisible:\s*false,/gm) || []).length, 1, 'duplicate detailModalVisible state');
  assert.equal((j.match(/onCloseDetails\s*\(/g) || []).length, 1, 'duplicate onCloseDetails handler');
});

test('admin lesson booking list filters records linked to demo identities', () => {
  const a = read('cloudfunctions/admin/index.js');
  has(a, /if \(action === 'listLessonBookings'\)[\s\S]*filterDataForMode/, 'admin lesson list must use the selected real/demo data mode filter');
});

test('student public teacher lookup excludes demo-origin profiles and demo-linked owners', () => {
  const a = read('cloudfunctions/student/index.js');
  const isolation = read('cloudfunctions/student/dataIsolation.js');
  has(isolation, /function isDemoRecord/, 'student data isolation needs a shared demo marker check');
  has(isolation, /dataOrigin === 'demo'/, 'student data isolation must recognize dataOrigin demo');
  has(a, /filterPublicTeachersForMode\(teachers, allUsers, mode\)/, 'public teacher list must use the linked-owner mode filter');
  has(isolation, /owner\.role === 'teacher'/, 'public teacher list must verify owner role');
  has(isolation, /owner\.teacherId === teacher\._id/, 'public teacher list must verify profile-owner linkage');
});

test('auto-confirm partitions explicit real/demo bookings and passes mode to transitions', () => {
  const a = read('cloudfunctions/autoConfirm/index.js');
  const isolation = read('cloudfunctions/autoConfirm/dataIsolation.js');
  has(a, /filterAutoConfirmCandidates\(reviewRows, relatedData\)/, 'review candidates must be filtered by mode');
  has(a, /filterAutoConfirmCandidates\(parentRows, relatedData\)/, 'parent confirmation candidates must be filtered by mode');
  has(a, /filterAutoConfirmCandidates\(legacyRows, relatedData\)/, 'legacy candidates must be filtered by mode');
  has(a, /flow\.releaseExpired\(booking\._id, nowIso, mode\)/, 'review release must receive the booking mode');
  has(a, /flow\.complete\(booking\._id, 'auto', nowIso, undefined, mode\)/, 'automatic completion must receive the booking mode');
  has(isolation, /resolveRecordMode/ , 'unclassified bookings must not be assigned to either mode');
  has(isolation, /owner\.role !== 'teacher'/, 'teacher ownership must be verified');
  has(isolation, /pkg\.studentId !== booking\.studentId/, 'package ownership must match booking student');
});


test('admin quota mutations validate selected mode and only block global/account operations in demo mode', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const packageGuard = read('cloudfunctions/admin/packageModeGuard.js');
  has(admin, /assertStudentInMode\\(tx,studentId\\)/, 'trial quota adjustment must validate student against selected mode');
  has(admin, /assertTeacherInMode\\(tx,id\\)/, 'teacher gift grants must validate teacher and owner against selected mode');
  has(admin, /assertStudentInMode\\(tx,id\\)/, 'management gift grants must validate student against selected mode');
  has(admin, /assertPackageModeOwnership/, 'package mutations must validate package and linked identities in selected mode');
  has(packageGuard, /demoData\\.belongsToMode/, 'package ownership guard must validate selected data mode');
  has(admin, /dataMode==='demo'\\?\\{isDemo:true,dataOrigin:'demo'\\}/, 'new demo packages must carry demo markers');
  const start = admin.indexOf('const demoModeRestrictedActions = new Set([');
  const end = admin.indexOf(']);', start);
  assert.ok(start >= 0 && end > start, 'demo global/account restriction list exists');
  const blocked = admin.slice(start, end);
  for (const action of ['generateInviteCode','resetUserBinding','updateConfig']) assert.ok(blocked.includes(action), action);
  for (const action of ['auditTeacher','recordViolation','adjustStudentQuota','adjustTeacherGiftQuota','adjustManagementGiftQuota','assignOrRenewPackage','confirmClosePackage','voidPackageRemainingLessons','adjustPackageRemainingLessons','deletePackage']) {
    assert.equal(blocked.includes(action), false, action + ' must use mode-aware record validation');
  }
  has(admin, /assertStudentInMode/, 'selected-mode student guard must exist');
  has(admin, /assertTeacherInMode/, 'selected-mode teacher guard must exist');
});

test('student confirmation displays backend errors such as an expired 48-hour deadline', () => {
  const page = read('miniprogram/pages/student/bookings/index.js');
  const api = read('miniprogram/utils/api.js');
  const start = page.indexOf('onConfirm(e){');
  const end = page.indexOf('onCancel(e)', start);
  assert.ok(start >= 0 && end > start, 'student confirmation handler must exist');
  const handler = page.slice(start, end);
  has(handler, /callCloud\('student',\{action:'confirmLesson'/,
    'student confirmation must use the shared cloud response handler');
  has(api, /if\s*\(!result\.ok\s*&&\s*result\.message\)\s*wx\.showToast\(\{\s*title:\s*result\.message/,
    'shared cloud response handler must display backend error messages');
});


test('first real administrator setup explicitly converts the seeded admin identity from demo to real', () => {
  const guide = read('README_下午部署指南.md');
  const start = guide.indexOf('## 第五步：配置首位管理员');
  const end = guide.indexOf('## 第六步：', start);
  assert.ok(start >= 0 && end > start, 'administrator setup section must exist');
  const section = guide.slice(start, end);
  has(section, /isDemo.{0,30}false/, 'admin seed must be explicitly changed to isDemo:false');
  has(section, /dataOrigin.{0,30}real/, 'admin seed must be explicitly changed to dataOrigin:real');
});


test('admin example manager supports separate demo, real, and unclassified views',()=>{const j=read('miniprogram/pages/admin/examples/index.js');const w=read('miniprogram/pages/admin/examples/index.wxml');has(j,/viewMode/,'data origin view state missing');has(j,/realItems/,'real data list missing');has(j,/unclassifiedItems/,'unclassified data list missing');has(w,/data-mode="demo"/,'demo switch missing');has(w,/data-mode="real"/,'real switch missing');has(w,/data-mode="unclassified"/,'unclassified switch missing');});
