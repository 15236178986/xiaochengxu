'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('app resolves the CloudBase session on launch and sends unbound users to invite registration', () => {
  const app = read('miniprogram/app.js');
  const routes = JSON.parse(read('miniprogram/app.json'));
  assert.ok(routes.pages.includes('pages/auth/index'));
  assert.ok(app.includes('this.refreshSession({ redirect: true })'));
  assert.ok(app.includes("action: 'getSession'"));
  assert.ok(app.includes('/pages/auth/index'));
  assert.ok(app.includes('session.loginAllowed'));
  assert.ok(app.includes('session.isRealAdmin === true'));
});

test('invite registration collects identity details and submits a server-validated invite', () => {
  const js = read('miniprogram/pages/auth/index.js');
  const wxml = read('miniprogram/pages/auth/index.wxml');
  assert.ok(js.includes("action: 'redeemInviteCode'"));
  assert.ok(js.includes('code,'));
  assert.ok(js.includes('name,'));
  assert.match(wxml, /邀请码（必填）/);
  assert.match(wxml, /姓名（必填）/);
  assert.match(wxml, /验证邀请码并绑定账号/);
  assert.doesNotMatch(wxml, /data-role="admin"|name="role"/);
});

test('invite redemption creates the account, profile and invite update in one transaction', () => {
  const auth = read('cloudfunctions/authService/index.js');
  assert.ok(auth.includes('db.runTransaction'));
  assert.ok(auth.includes("transaction.collection('accounts').add"));
  assert.ok(auth.includes("transaction.collection(records.profileCollection).add"));
  assert.ok(auth.includes("transaction.collection('inviteCodes').doc(invite._id).update"));
  assert.ok(auth.includes('buildRegistrationRecords'));
  assert.ok(auth.includes('operatorIsRealAdmin'));
});
