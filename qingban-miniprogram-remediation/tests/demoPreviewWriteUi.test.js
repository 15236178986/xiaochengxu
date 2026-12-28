'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('current-view write permission allows demo admin previews but keeps real admin previews read-only', () => {
  const originalGetApp = global.getApp;
  let app = {
    globalData: {
      user: { role: 'admin' },
      isRealAdmin: true,
      dataMode: 'real'
    }
  };
  global.getApp = () => app;
  const apiPath = path.join(root, 'miniprogram/utils/api.js');
  delete require.cache[apiPath];
  try {
    const api = require(apiPath);
    assert.equal(typeof api.canWriteCurrentView, 'function', 'API must expose the shared current-view write gate');
    assert.equal(api.canWriteCurrentView(), false, 'real-data admin preview must remain read-only');
    app.globalData.dataMode = 'demo';
    assert.equal(api.canWriteCurrentView(), true, 'demo admin preview must allow demo-side actions');
    app.globalData.user = { role: 'student' };
    app.globalData.isRealAdmin = false;
    assert.equal(api.canWriteCurrentView(), true, 'ordinary student and teacher sessions retain their normal actions');
  } finally {
    if (originalGetApp === undefined) delete global.getApp;
    else global.getApp = originalGetApp;
    delete require.cache[apiPath];
  }
});

test('student and teacher action pages gate write controls by current-view permission, not admin-preview identity alone', () => {
  const pages = [
    {
      js: 'miniprogram/pages/student/detail/index.js',
      wxml: 'miniprogram/pages/student/detail/index.wxml',
      label: 'student teacher-detail booking'
    },
    {
      js: 'miniprogram/pages/student/bookings/index.js',
      wxml: 'miniprogram/pages/student/bookings/index.wxml',
      label: 'student booking cancel and parent confirmation'
    },
    {
      js: 'miniprogram/pages/teacher/bookings/index.js',
      wxml: 'miniprogram/pages/teacher/bookings/index.wxml',
      label: 'teacher accept/reject, receipt and gift workflows'
    },
    {
      js: 'miniprogram/pages/teacher/packages/index.js',
      wxml: 'miniprogram/pages/teacher/packages/index.wxml',
      label: 'teacher package close request'
    }
  ];

  for (const page of pages) {
    const js = read(page.js);
    const wxml = read(page.wxml);
    assert.match(js, /canWriteCurrentView/, page.label + ' page must compute the shared permission');
    assert.match(wxml, /canWriteCurrentView/, page.label + ' controls must be available in demo preview and hidden in real preview');
  }
});
