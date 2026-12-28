const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('admin cloud calls carry the current preview role and reject admin writes from student/teacher preview',()=>{
  const api=read('miniprogram/utils/api.js');
  const admin=read('cloudfunctions/admin/index.js');
  assert.match(api,/payload\.previewRole\s*=\s*globalData\.previewRole/);
  assert.match(admin,/event\.previewRole/);
  assert.match(admin,/dataMode === 'real' && \(event\.previewRole === 'student' \|\| event\.previewRole === 'teacher'\)/);
  assert.match(admin,/只读模式，禁止执行管理操作/);
});
