const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('operation log overview exposes filters, pagination, old/new fields and export action',()=>{
  const page=read('miniprogram/pages/admin/operation-log/index.js');
  const wxml=read('miniprogram/pages/admin/operation-log/index.wxml');
  const admin=read('cloudfunctions/admin/index.js');
  assert.match(page,/action:'getOperationLogOverview'/);
  assert.match(page,/action:'exportOperationLogXlsx'/);
  assert.match(page,/onReachBottom/);
  assert.match(page,/onFilterType/);
  assert.match(wxml,/变更前/);
  assert.match(wxml,/变更后/);
  assert.match(admin,/action === 'getOperationLogOverview'/);
  assert.match(admin,/action === 'exportOperationLogXlsx'/);
  assert.match(admin,/getModeOperationLogRows/);
});
