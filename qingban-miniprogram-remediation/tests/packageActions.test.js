const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  buildVoidRemainingUpdate,
  buildAdjustRemainingUpdate,
  buildSoftDeleteUpdate
} = require('../cloudfunctions/admin/packageLedger');

function pkg(overrides = {}) {
  return {
    _id:'package-1', status:'active', totalLessons:10, remainingLessons:5,
    pendingLessons:1, usedLessons:3, noShowLessons:1, voidedLessons:0,
    operationHistory:[], ...overrides
  };
}

test('voiding a package only voids its remaining credits and preserves pending and consumed counts', () => {
  const patch = buildVoidRemainingUpdate(pkg(), 'admin-openid', '2026-12-28T10:00:00.000Z', 'real');
  assert.equal(patch.remainingLessons, 0);
  assert.equal(patch.voidedLessons, 5);
  assert.equal(patch.operationHistory[0].action, 'admin_void_remaining_lessons');
  assert.equal(patch.operationHistory[0].remainingBefore, 5);
  assert.equal(patch.operationHistory[0].remainingAfter, 0);
  assert.equal(patch.operationHistory[0].pendingBefore, undefined);
});

test('voiding remaining credits refuses empty or non-active packages', () => {
  assert.throws(() => buildVoidRemainingUpdate(pkg({remainingLessons:0}), 'admin', 'now', 'real'), /没有可作废的剩余课时/);
  assert.throws(() => buildVoidRemainingUpdate(pkg({status:'closed'}), 'admin', 'now', 'real'), /仅进行中的课时包可以作废剩余课时/);
});

test('adjusting remaining credits updates total by the same delta and records before and after', () => {
  const patch = buildAdjustRemainingUpdate(pkg(), 7, 'admin-openid', '2026-12-28T10:00:00.000Z', 'demo');
  assert.equal(patch.remainingLessons, 7);
  assert.equal(patch.totalLessons, 12);
  assert.equal(patch.operationHistory[0].action, 'admin_adjust_remaining_lessons');
  assert.equal(patch.operationHistory[0].remainingBefore, 5);
  assert.equal(patch.operationHistory[0].remainingAfter, 7);
  assert.equal(patch.operationHistory[0].totalBefore, 10);
  assert.equal(patch.operationHistory[0].totalAfter, 12);
  assert.equal(patch.operationHistory[0].dataMode, 'demo');
});

test('adjusting remaining credits accepts zero but rejects invalid, unchanged, or ledger-inconsistent values', () => {
  const zero = buildAdjustRemainingUpdate(pkg(), 0, 'admin', 'now', 'real');
  assert.equal(zero.remainingLessons, 0);
  assert.equal(zero.totalLessons, 5);
  assert.throws(() => buildAdjustRemainingUpdate(pkg(), -1, 'admin', 'now', 'real'), /非负整数/);
  assert.throws(() => buildAdjustRemainingUpdate(pkg(), 5, 'admin', 'now', 'real'), /无需调整/);
  assert.throws(() => buildAdjustRemainingUpdate(pkg({totalLessons:9}), 6, 'admin', 'now', 'real'), /课时账目不平/);
});

test('soft deletion preserves the package record, voids only its remaining balance, and records the deletion', () => {
  const patch = buildSoftDeleteUpdate(pkg({totalLessons:5,remainingLessons:5,pendingLessons:0,usedLessons:0,noShowLessons:0}), 'admin-openid', '2026-12-28T10:00:00.000Z', 'real');
  assert.equal(patch.status, 'deleted');
  assert.equal(patch.remainingLessons, 0);
  assert.equal(patch.voidedLessons, 5);
  assert.equal(patch.deletedBy, 'admin-openid');
  assert.equal(patch.operationHistory[0].action, 'admin_soft_delete');
});

test('soft deletion refuses any package with consumed, pending, or no-show credits', () => {
  assert.throws(() => buildSoftDeleteUpdate(pkg(), 'admin', 'now', 'real'), /存在课程使用记录，不能删除课时包/);
  assert.throws(() => buildSoftDeleteUpdate(pkg({totalLessons:6,remainingLessons:5,usedLessons:0,pendingLessons:1,noShowLessons:0}), 'admin', 'now', 'real'), /存在课程使用记录，不能删除课时包/);
});

test('package deletion is soft and operational package filters hide deleted packages in all data modes', () => {
  const admin = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  const ledger = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/packageLedger.js'), 'utf8');
  const demo = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/demoData.js'), 'utf8');
  const student = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/student/dataIsolation.js'), 'utf8');
  const teacher = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/teacher/dataIsolation.js'), 'utf8');
  assert.match(admin, /action === 'deletePackage'/);
  assert.match(ledger, /status:\s*'deleted'/);
  assert.match(admin, /where\(\{\s*packageId\s*\}\)\.limit\(1\)/);
  assert.match(demo, /row\.status !== 'deleted'/);
  assert.match(student, /pkg\.status !== 'deleted'/);
  assert.match(teacher, /row\.status !== 'deleted'/);
});

test('package actions validate ownership and data mode for package, student, teacher and teacher owner', () => {
  const admin = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  assert.match(admin, /const assertPackageInMode = async/);
  assert.match(admin, /demoData\.belongsToMode\(pkg, dataMode\)/);
  assert.match(admin, /demoData\.belongsToMode\(student, dataMode\)/);
  assert.match(admin, /demoData\.belongsToMode\(teacher, dataMode\)/);
  assert.match(admin, /demoData\.belongsToMode\(owner, dataMode\)/);
});

test('admin package page exposes the three distinct actions and keeps voided balance visible', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/admin/packages/index.wxml'), 'utf8');
  const pageJs = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/admin/packages/index.js'), 'utf8');
  assert.match(wxml, /作废剩余课时/);
  assert.match(wxml, /修改剩余课时/);
  assert.match(wxml, /删除误创建包/);
  assert.match(wxml, /item\.voidedLessons/);
  assert.match(pageJs, /action: 'adjustPackageRemainingLessons'/);
  assert.match(pageJs, /action: 'voidPackageRemainingLessons'/);
  assert.match(pageJs, /action: 'deletePackage'/);
});

test('package mutations are not blanket-blocked in demo mode after mode-aware guards are installed', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  const start = source.indexOf('const demoModeWriteActions = new Set([');
  const end = source.indexOf(']);', start);
  const blocked = source.slice(start, end);
  assert.doesNotMatch(blocked, /assignOrRenewPackage|confirmClosePackage|voidPackageRemainingLessons|adjustPackageRemainingLessons|deletePackage/);
});
