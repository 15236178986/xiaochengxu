const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'miniprogram/app.js');
const apiPath = path.join(root, 'miniprogram/utils/api.js');
const dashboardJsPath = path.join(root, 'miniprogram/pages/admin/dashboard/index.js');
const dashboardWxmlPath = path.join(root, 'miniprogram/pages/admin/dashboard/index.wxml');

function loadApp({ storedMode = '', user = null, isRealAdmin = false } = {}) {
  let definition;
  const storage = new Map([['qingban_data_mode', storedMode]]);
  const calls = [];
  global.App = value => { definition = value; };
  global.wx = {
    cloud: { init: options => calls.push(['cloud.init', options]) },
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => { storage.set(key, value); calls.push(['storage', key, value]); },
    reLaunch: options => calls.push(['reLaunch', options]),
    showToast: options => calls.push(['toast', options]),
    showModal: options => calls.push(['modal', options])
  };
  delete require.cache[require.resolve(appPath)];
  require(appPath);
  definition.globalData.user = user;
  definition.globalData.isRealAdmin = isRealAdmin;
  return { app: definition, calls, storage };
}

test('app initializes global data mode from validated persistent setting and defaults to real', () => {
  const demo = loadApp({ storedMode: 'demo' });
  demo.app.onLaunch();
  assert.equal(demo.app.globalData.dataMode, 'demo');

  const invalid = loadApp({ storedMode: 'unclassified' });
  invalid.app.onLaunch();
  assert.equal(invalid.app.globalData.dataMode, 'real');

  const fresh = loadApp();
  fresh.app.onLaunch();
  assert.equal(fresh.app.globalData.dataMode, 'real');
});

test('only a verified real administrator can switch global data mode', () => {
  const admin = loadApp({
    storedMode: 'real',
    user: { role: 'admin' },
    isRealAdmin: true
  });
  admin.app.globalData.previewRole = 'teacher';
  admin.app.globalData.previewTeacherId = 'teacher-real';
  admin.app.globalData.previewStudentId = 'student-real';

  assert.equal(admin.app.switchDataMode('demo'), true);
  assert.equal(admin.app.globalData.dataMode, 'demo');
  assert.equal(admin.storage.get('qingban_data_mode'), 'demo');
  assert.equal(admin.app.globalData.previewRole, 'admin');
  assert.equal(admin.app.globalData.previewTeacherId, '');
  assert.equal(admin.app.globalData.previewStudentId, '');
  assert.ok(admin.calls.some(call => call[0] === 'reLaunch' && call[1].url === '/pages/admin/dashboard/index'));

  const ordinary = loadApp({ user: { role: 'student' }, isRealAdmin: false });
  assert.equal(ordinary.app.switchDataMode('demo'), false);
  assert.equal(ordinary.app.globalData.dataMode, 'real');
  assert.equal(ordinary.calls.some(call => call[0] === 'storage'), false);
});

test('global data mode rejects unsupported values without changing stored mode', () => {
  const admin = loadApp({ user: { role: 'admin' }, isRealAdmin: true });
  assert.equal(admin.app.switchDataMode('unknown'), false);
  assert.equal(admin.app.globalData.dataMode, 'real');
  assert.equal(admin.storage.get('qingban_data_mode'), '');
});

test('cloud requests inject the administrator global mode and ignore page-supplied mode', async () => {
  let captured;
  global.getApp = () => ({
    globalData: {
      user: { role: 'admin' },
      isRealAdmin: true,
      dataMode: 'demo',
      previewRole: 'teacher',
      previewTeacherId: 'teacher-demo',
      previewStudentId: ''
    }
  });
  global.wx = {
    cloud: {
      callFunction: async options => {
        captured = options;
        return { result: { ok: true } };
      }
    },
    showToast() {}
  };
  delete require.cache[require.resolve(apiPath)];
  const { callCloud } = require(apiPath);
  await callCloud('teacher', { action: 'getDashboard', dataMode: 'real' });
  assert.equal(captured.data.dataMode, 'demo');
  assert.equal(captured.data.previewTeacherId, 'teacher-demo');
});

test('ordinary user requests cannot select a global admin data mode', async () => {
  let captured;
  global.getApp = () => ({
    globalData: {
      user: { role: 'student' },
      isRealAdmin: false,
      dataMode: 'demo',
      previewRole: '',
      previewTeacherId: '',
      previewStudentId: ''
    }
  });
  global.wx = {
    cloud: {
      callFunction: async options => {
        captured = options;
        return { result: { ok: true } };
      }
    },
    showToast() {}
  };
  delete require.cache[require.resolve(apiPath)];
  const { callCloud } = require(apiPath);
  await callCloud('student', { action: 'listMyBookings', dataMode: 'demo' });
  assert.equal(Object.hasOwn(captured.data, 'dataMode'), false);
});

test('admin dashboard exposes a clear global real/demo mode control', () => {
  const js = fs.readFileSync(dashboardJsPath, 'utf8');
  const wxml = fs.readFileSync(dashboardWxmlPath, 'utf8');
  assert.match(js, /onSwitchDataMode/);
  assert.match(wxml, /data-mode/);
  assert.match(wxml, /真实数据模式|示例数据模式/);
  assert.match(wxml, /bindtap="onSwitchDataMode"/);
});
