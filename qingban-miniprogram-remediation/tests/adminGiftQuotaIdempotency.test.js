const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function makeHarness() {
  const state = {
    users: [
      { _id: 'admin-1', _openid: 'admin-openid', role: 'admin', isDemo: false, dataOrigin: 'real' },
      { _id: 'teacher-user', _openid: 'teacher-openid', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [
      { _id: 'teacher-1', userId: 'teacher-user', name: '教师甲', teacherGiftQuota: 2, teacherGiftHistory: [], isDemo: false, dataOrigin: 'real' }
    ]
  };
  const collection = name => ({
    criteria: null,
    where(criteria) { this.criteria = criteria; return this; },
    limit() { return this; },
    async get() {
      const rows = state[name] || [];
      return { data: rows.filter(row => !this.criteria || Object.entries(this.criteria).every(([key, value]) => row[key] === value)) };
    },
    doc(id) {
      return {
        async get() { return { data: (state[name] || []).find(row => row._id === id) || null }; },
        async update({ data }) {
          const row = (state[name] || []).find(item => item._id === id);
          if (!row) throw new Error('missing ' + name + '/' + id);
          Object.assign(row, data);
        }
      };
    }
  });
  const db = { command: {}, collection, async runTransaction(callback) { return callback({ collection }); } };
  const cloud = { DYNAMIC_CURRENT_ENV: 'test', init() {}, database() { return db; }, getWXContext() { return { OPENID: 'admin-openid' }; } };
  return { state, cloud };
}

async function loadAdmin(cloud) {
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/admin/index');
    delete require.cache[file];
    return require(file);
  } finally {
    Module._load = originalLoad;
  }
}

test('retrying the same admin teacher-gift grant request does not increase quota twice', async () => {
  const { state, cloud } = makeHarness();
  const admin = await loadAdmin(cloud);
  const event = { action: 'adjustTeacherGiftQuota', teacherId: 'teacher-1', delta: 5, requestId: 'grant_req_0001' };

  const first = await admin.main(event);
  const second = await admin.main(event);

  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, true, second.message);
  assert.equal(state.teachers[0].teacherGiftQuota, 7);
  assert.equal(state.teachers[0].teacherGiftHistory.length, 1);
  assert.equal(state.teachers[0].teacherGiftHistory[0].requestId, event.requestId);
});

test('admin teacher-gift request id cannot be reused with a different grant amount', async () => {
  const { state, cloud } = makeHarness();
  const admin = await loadAdmin(cloud);
  const first = await admin.main({ action: 'adjustTeacherGiftQuota', teacherId: 'teacher-1', delta: 5, requestId: 'grant_req_0002' });
  const second = await admin.main({ action: 'adjustTeacherGiftQuota', teacherId: 'teacher-1', delta: 8, requestId: 'grant_req_0002' });

  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, false);
  assert.match(second.message, /请求标识已被占用/);
  assert.equal(state.teachers[0].teacherGiftQuota, 7);
  assert.equal(state.teachers[0].teacherGiftHistory.length, 1);
});

test('admin teacher gift grant UI reuses request id and locks the grant controls while pending', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const js = fs.readFileSync(path.join(root, 'miniprogram/pages/admin/teachers/index.js'), 'utf8');
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/admin/teachers/index.wxml'), 'utf8');
  assert.match(js, /requestId, reason: '管理员分配老师赠课额度'/);
  assert.match(js, /giftGrantRequestId/);
  assert.match(wxml, /disabled="{{giftGrantRequestId \|\| giftGranting}}"/);
  assert.match(wxml, /loading="{{giftGranting}}"/);
  const start = js.indexOf('async onGrantTeacherGift');
  const end = js.indexOf('async onViolation', start);
  assert.ok(start >= 0 && end > start);
  const handler = js.slice(start, end);
  assert.match(handler, /const refreshed = await this\.loadData\(\)/);
  assert.match(handler, /if \(refreshed\)/);
  assert.match(handler, /giftGrantRequestId: ''/);
});
