'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('../cloudfunctions/common/helpers');

function fakeDb(account) {
  const calls = [];
  return {
    calls,
    collection(name) {
      return {
        where(query) {
          calls.push({ name, query });
          return {
            limit(count) {
              assert.equal(count, 1);
              return {
                async get() { return { data: account ? [account] : [] }; }
              };
            }
          };
        }
      };
    }
  };
}

test('missing OPENID resolves to an unprivileged guest and ignores client-supplied identity', async () => {
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const db = fakeDb({ accountId: 'attacker-admin', role: 'admin', isRealAdmin: true });
    const cloud = { getWXContext: () => ({ OPENID: '' }) };
    const caller = await helpers.resolveCallerContext(cloud, db, {
      __testCaller: { accountId: 'attacker-admin', role: 'admin', isRealAdmin: true }
    });
    assert.equal(caller.role, 'guest');
    assert.equal(caller.isRealAdmin, false);
    assert.equal(caller.accountId, 'guest');
    assert.equal(helpers.isAccountLoginAllowed(caller), false);
    assert.equal(db.calls.length, 0);
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('OPENID resolves the account from the server-side accounts collection', async () => {
  const account = {
    accountId: 'admin-1',
    name: '管理员',
    role: 'admin',
    isRealAdmin: true,
    dataMode: 'real',
    status: 'active',
    expiresAt: null
  };
  const db = fakeDb(account);
  const cloud = { getWXContext: () => ({ OPENID: 'server-openid-1' }) };
  const caller = await helpers.resolveCallerContext(cloud, db, {
    role: 'student',
    accountId: 'client-forged-id',
    dataMode: 'demo'
  });
  assert.equal(caller.accountId, 'admin-1');
  assert.equal(caller.isRealAdmin, true);
  assert.equal(caller.boundDataMode, 'real');
  assert.deepEqual(db.calls, [{
    name: 'accounts',
    query: { openidHash: 'server-openid-1', isDeleted: false }
  }]);
});

test('unknown OPENID remains unprivileged even when event contains forged admin fields', async () => {
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const db = fakeDb(null);
    const cloud = { getWXContext: () => ({ OPENID: 'unknown-openid' }) };
    const caller = await helpers.resolveCallerContext(cloud, db, {
      __testCaller: { accountId: 'forged', role: 'admin', isRealAdmin: true }
    });
    assert.equal(caller.accountId, 'guest');
    assert.equal(caller.role, 'guest');
    assert.equal(caller.isRealAdmin, false);
    assert.equal(helpers.isAccountLoginAllowed(caller), false);
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('test identity injection is available only in NODE_ENV=test', async () => {
  const oldEnv = process.env.NODE_ENV;
  const injected = { accountId: 'test-admin', name: '测试管理员', role: 'admin', isRealAdmin: true };
  const db = fakeDb(null);
  const cloud = { getWXContext: () => ({ OPENID: '' }) };
  try {
    process.env.NODE_ENV = 'production';
    const productionCaller = await helpers.resolveCallerContext(cloud, db, { __testCaller: injected });
    assert.equal(productionCaller.accountId, 'guest');
    process.env.NODE_ENV = 'test';
    const testCaller = await helpers.resolveCallerContext(cloud, db, { __testCaller: injected });
    assert.equal(testCaller.accountId, 'test-admin');
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('all interactive cloud services use server-resolved caller identity', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const services = [
    'accountService', 'authService', 'bookingService',
    'complaintService', 'dataService', 'studentService', 'teacherService'
  ];
  for (const service of services) {
    const entryPath = service === 'dataService' ? 'actions.js' : 'index.js';
    const source = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', service, entryPath), 'utf8');
    assert.ok(source.includes('resolveCallerContext(cloud, db, event)'), service + ' must resolve caller from CloudBase context');
    assert.ok(!source.includes('event.__testCaller ||'), service + ' must not have a client-controlled/default identity fallback');
    assert.doesNotMatch(source, /isRealAdmin:\\s*true,\\s*accountId:/, service + ' must not hard-code an administrator identity');
  }
});

test('real administrator preview resolves a real teacher account for the selected mode without admin privileges', async () => {
  const adminAccount = {
    accountId: 'admin-1', name: '管理员', role: 'admin',
    isRealAdmin: true, dataMode: 'real', status: 'active', isDeleted: false
  };
  const teacherAccount = {
    accountId: 'teacher-demo-1', name: '示例教师', role: 'teacher',
    isRealAdmin: false, dataMode: 'demo', status: 'active', isDeleted: false
  };
  const calls = [];
  const db = {
    collection(name) {
      return {
        where(query) {
          calls.push({ name, query });
          return {
            limit() {
              return {
                async get() {
                  if (query.openidHash === 'admin-openid') return { data: [adminAccount] };
                  if (query.role === 'teacher' && query.dataMode === 'demo') return { data: [teacherAccount] };
                  return { data: [] };
                }
              };
            }
          };
        }
      };
    }
  };
  const cloud = { getWXContext: () => ({ OPENID: 'admin-openid' }) };
  const caller = await helpers.resolveCallerContext(cloud, db, { viewRole: 'teacher', dataMode: 'demo' });
  assert.equal(caller.accountId, 'teacher-demo-1');
  assert.equal(caller.role, 'teacher');
  assert.equal(caller.isRealAdmin, false);
  assert.equal(caller.operatorIsRealAdmin, true);
  assert.equal(caller.isAdminPreview, true);
  assert.equal(caller.boundDataMode, 'demo');
  assert.equal(helpers.isAccountLoginAllowed(caller), true);
  assert.throws(() => helpers.assertRealAdmin(caller), /仅真实管理员/);
  assert.deepEqual(calls[1].query, { role: 'teacher', dataMode: 'demo', status: 'active', isDeleted: false });
});

test('administrator preview fails closed when the selected mode has no active account for that role', async () => {
  const adminAccount = {
    accountId: 'admin-1', name: '管理员', role: 'admin',
    isRealAdmin: true, dataMode: 'real', status: 'active', isDeleted: false
  };
  const db = {
    collection() {
      return {
        where(query) {
          return {
            limit() {
              return {
                async get() { return query.openidHash ? { data: [adminAccount] } : { data: [] }; }
              };
            }
          };
        }
      };
    }
  };
  const cloud = { getWXContext: () => ({ OPENID: 'admin-openid' }) };
  await assert.rejects(
    helpers.resolveCallerContext(cloud, db, { viewRole: 'student', dataMode: 'real' }),
    /没有可用于预览的学生账号/
  );
});
