const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('every parent or automatic formal lesson completion audits the package balance mutation', () => {
  for (const fn of ['student', 'teacher', 'autoConfirm']) {
    const source = fs.readFileSync(
      path.join(__dirname, '../cloudfunctions', fn, 'lessonFlow.js'),
      'utf8'
    );
    const start = source.indexOf('async function complete(');
    assert.ok(start >= 0, fn + ' completion handler must exist');
    const next = source.indexOf('async function voidLesson(', start);
    const complete = source.slice(start, next < 0 ? source.length : next);
    const packageUpdate = complete.match(/await\s+(?:packageRef|p)\.update\(\s*\{\s*data:\s*\{([\s\S]*?)\}\s*\}\s*\)/);
    assert.ok(packageUpdate, fn + ' formal completion must update its package in the transaction');
    assert.match(packageUpdate[1], /operationHistory:/,
      fn + ' package balance changes must append an audit entry');
    assert.match(packageUpdate[1], /action:\s*source\s*===\s*['"]auto['"]\s*\?\s*['"]auto_complete_formal['"]\s*:\s*['"]parent_confirm_formal['"]/,
      fn + ' audit entry must identify the completion source');
  }
});

test('administrator formal void audit records every affected package balance', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '../cloudfunctions/admin/lessonFlow.js'),
    'utf8'
  );
  assert.match(source, /action:'admin_void_formal',bookingId:id,by:admin,at:now,restoreFormalCredit,pendingBefore,pendingAfter,remainingBefore,remainingAfter,usedBefore,usedAfter/);
});


test('parent confirmation cannot bypass the 48-hour deadline before the timer catches up', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '../cloudfunctions/student/lessonFlow.js'),
    'utf8'
  );
  const start = source.indexOf('async function complete(');
  const next = source.indexOf('async function voidLesson(', start);
  const complete = source.slice(start, next < 0 ? source.length : next);
  assert.match(
    complete,
    /source === 'parent'[\\s\\S]*parentDeadlineAt[\\s\\S]*deadline <= Date\\.parse\\(now\\)/,
    'parent confirmation must be rejected at or after its 48-hour deadline'
  );
});
