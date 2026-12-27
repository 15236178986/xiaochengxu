const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('admin teacher audit and violation actions reject demo-linked teacher records', () => {
  const admin = read('cloudfunctions/admin/index.js');
  assert.match(admin, /action === 'auditTeacher'[\s\S]*?assertOperationalTeacher\(/,
    'teacher audit must validate the teacher and owning account');
  assert.match(admin, /action === 'recordViolation'[\s\S]*?assertOperationalTeacher\(/,
    'violation handling must validate the teacher and owning account');
});

test('admin teacher changes and package closure append operation history', () => {
  const admin = read('cloudfunctions/admin/index.js');
  const audit = admin.match(/if \(action === 'auditTeacher'\)[\s\S]*?if \(action === 'recordViolation'\)/)?.[0] || '';
  const violation = admin.match(/if \(action === 'recordViolation'\)[\s\S]*?if \(action === 'generateInviteCode'\)/)?.[0] || '';
  const close = admin.match(/if \(action === 'confirmClosePackage'\)[\s\S]*?if \(action === 'listLessonBookings'\)/)?.[0] || '';
  assert.match(audit, /operationHistory/, 'teacher audit changes need an audit trail');
  assert.match(violation, /operationHistory/, 'teacher violation changes need an audit trail');
  assert.match(close, /assertOperationalPackage\(pkg\)/, 'package closure must reject demo packages');
  assert.match(close, /operationHistory/, 'package closure needs an audit trail');
});
