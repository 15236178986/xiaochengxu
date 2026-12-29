const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../cloudfunctions/auth/accessPolicy');

test('only a non-demo admin account receives real administrator status', () => {
  assert.equal(policy.isRealAdminUser({ _id: 'admin-real', role: 'admin', isDemo: false, dataOrigin: 'real' }), true);
  assert.equal(policy.isRealAdminUser({ _id: 'admin-demo', role: 'admin', isDemo: true, dataOrigin: 'demo' }), false);
  assert.equal(policy.isRealAdminUser({ _id: 'admin-stale-flag', role: 'admin', isDemo: true, dataOrigin: 'real' }), false);
  assert.equal(policy.isRealAdminUser({ _id: 'admin-unmarked', role: 'admin' }), false);
  assert.equal(policy.isRealAdminUser({ _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' }), false);
});

test('demo identities cannot enter real account login', () => {
  assert.equal(policy.isLoginAllowed({ _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' }), true);
  assert.equal(policy.isLoginAllowed({ _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo' }), false);
  assert.equal(policy.isLoginAllowed({ _id: 'admin-demo', role: 'admin', isDemo: true, dataOrigin: 'demo' }), false);
  assert.equal(policy.isLoginAllowed({ _id: 'admin-unmarked', role: 'admin' }), false);
  assert.equal(policy.isLoginAllowed({ _id: 'admin-real', role: 'admin', isDemo: false, dataOrigin: 'real' }), true);
  assert.equal(policy.isLoginAllowed({ _id: 'legacy-demo', role: 'teacher', isExample: true }), false);
});

test('invite expiry is parsed through the shared account date policy',()=>{
  const valid=policy.parseValidUntil('2027-01-31');
  assert.equal(Number.isFinite(valid),true);
  assert.equal(policy.parseValidUntil('not-a-date'),NaN);
});
test('auth login and legacy binding reset use the shared administrator access policy', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/auth/index.js'), 'utf8');
  assert.match(source, /isLoginAllowed\(user,\s*now\)/, 'login must apply disabled and expiry policy using the current timestamp');
  assert.match(source, /isRealAdminUser\(user\)/, 'login must not grant admin preview to a demo admin');
  assert.match(source, /isRealAdminUser\(caller\)/, 'legacy binding reset must require a real admin');
});

test('admin cloud function rejects demo administrator identities at its entry guard', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');
  const start = source.indexOf('async function requireAdmin');
  const end = source.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start, 'requireAdmin guard must exist');
  assert.match(source.slice(start, end), /user\.isDemo !== false/,
    'every admin cloud action must require an explicit non-demo marker');
  assert.match(source.slice(start, end), /user\.dataOrigin !== 'real'/,
    'every admin cloud action must require an explicit real-data marker');
});
