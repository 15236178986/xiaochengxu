'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const { canWriteTeacherActions } = require('../miniprogram/utils/api');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('teacher action pages gate writes by demo-preview permission instead of admin-preview identity alone', () => {
  const pages = [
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
    assert.match(js, /canWriteTeacherActions/, page.label + ' page must resolve demo-preview write permission');
    assert.match(wxml, /canWriteTeacherActions/, page.label + ' controls must remain hidden in real preview and available in demo preview');
  }
});


test('teacher action permission allows teachers and only explicitly selected demo teacher previews', () => {
  const originalGetApp = global.getApp;
  try {
    const cases = [
      [{ user: { role: 'teacher' }, isRealAdmin: false }, true, 'ordinary teacher'],
      [{ user: { role: 'admin' }, isRealAdmin: true, previewRole: 'teacher', previewTeacherId: 'real-t', dataMode: 'real' }, false, 'real-data admin preview'],
      [{ user: { role: 'admin' }, isRealAdmin: true, previewRole: 'teacher', previewTeacherId: 'demo-t', dataMode: 'demo' }, true, 'validated demo teacher preview'],
      [{ user: { role: 'admin' }, isRealAdmin: true, previewRole: 'student', previewStudentId: 'demo-s', dataMode: 'demo' }, false, 'non-teacher preview'],
      [{ user: { role: 'admin' }, isRealAdmin: true, previewRole: 'teacher', previewTeacherId: '', dataMode: 'demo' }, false, 'demo preview without a selected teacher']
    ];
    for (const [globalData, expected, label] of cases) {
      global.getApp = () => ({ globalData });
      assert.equal(canWriteTeacherActions(), expected, label);
    }
  } finally {
    if (originalGetApp) global.getApp = originalGetApp;
    else delete global.getApp;
  }
});
