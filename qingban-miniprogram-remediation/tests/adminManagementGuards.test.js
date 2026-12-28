const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const block = (source, start, end) => {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing source block: ${start}`);
  return source.slice(from, to);
};

test('admin teacher audit and violation actions reject demo-linked teacher records', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const audit = block(admin, "if (action === 'auditTeacher')", "if (action === 'recordViolation')");
  const violation = block(admin, "if (action === 'recordViolation')", "if (action === 'generateInviteCode')");
  assert.match(audit, /assertTeacherInMode\(tx,teacherId\)/,
    'teacher audit must validate the teacher and owning account against the selected mode');
  assert.match(violation, /assertTeacherInMode\(tx,teacherId\)/,
    'violation handling must validate the teacher and owning account against the selected mode');
});

test('admin teacher changes and package closure append operation history', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const audit = block(admin, "if (action === 'auditTeacher')", "if (action === 'recordViolation')");
  const violation = block(admin, "if (action === 'recordViolation')", "if (action === 'generateInviteCode')");
  const close = block(admin, "if (action === 'confirmClosePackage')", "if (action === 'listLessonBookings')");
  assert.match(audit, /operationHistory/, 'teacher audit changes need an audit trail');
  assert.match(violation, /operationHistory/, 'teacher violation changes need an audit trail');
  assert.match(close, /assertPackageInMode\(tx, packageId\)/, 'package closure must validate linked records against the selected data mode');
  assert.match(close, /operationHistory/, 'package closure needs an audit trail');
});

test('trial quota changes and invite-code creation preserve administrator audit records', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const quota = block(admin, "if (action === 'adjustStudentQuota')", "if (action === 'adjustTeacherGiftQuota'");
  const invite = block(admin, "if (action === 'generateInviteCode')", "if (action === 'adjustStudentQuota')");
  assert.match(quota, /trialQuotaHistory/, 'trial quota changes need an auditable history');
  assert.match(quota, /by: openid/, 'trial quota history must identify the administrator');
  assert.match(invite, /createdBy: openid/, 'invite codes must identify their creator');
  assert.match(invite, /operationHistory/, 'invite-code creation needs an operation record');
});

test('admin package assignment and renewal are transactional and record before/after balances', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const packages = block(admin, "if (action === 'assignOrRenewPackage')", "if (action === 'confirmClosePackage')");
  assert.match(packages, /await db\.runTransaction\(async tx =>/);
  assert.match(packages, /demoData\.belongsToMode\(student,dataMode\)/);
  assert.match(packages, /demoData\.belongsToMode\(teacher,dataMode\)/);
  assert.match(packages, /assertPackageInMode\(tx, packageId\)/);
  assert.match(packages, /totalBefore,totalAfter,remainingBefore,remainingAfter/);
  assert.match(packages, /totalBefore:0,totalAfter:qty,remainingBefore:0,remainingAfter:qty,usedBefore:0,usedAfter:0/);
});
