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
    const source = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', service, 'index.js'), 'utf8');
    assert.ok(source.includes('resolveCallerContext(cloud, db, event)'), service + ' must resolve caller from CloudBase context');
    assert.ok(!source.includes('event.__testCaller ||'), service + ' must not have a client-controlled/default identity fallback');
    assert.doesNotMatch(source, /isRealAdmin:\\s*true,\\s*accountId:/, service + ' must not hard-code an administrator identity');
  }
});
