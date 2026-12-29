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


function loadTeacherPage(relativePath, dataMode = 'demo') {
  const Module = require('node:module');
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalGetApp = global.getApp;
  const originalWx = global.wx;
  const calls = [];
  let modalOptions = null;
  const app = {
    globalData: {
      user: { role: 'admin' },
      isRealAdmin: true,
      dataMode,
      previewRole: 'teacher',
      previewTeacherId: dataMode === 'demo' ? 'teacher-demo' : 'teacher-real'
    }
  };
  const wxApi = {
    showToast() {},
    showModal(options) { modalOptions = options; }
  };
  let definition;
  global.Page = value => { definition = value; };
  global.getApp = () => app;
  global.wx = wxApi;
  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') return {
      callCloud: async (name, payload) => {
        calls.push({ name, payload });
        if (payload.action === 'listBookings') return { ok: true, bookings: [] };
        if (payload.action === 'listStudents') return { ok: true, students: [{ _id: 'student-demo', name: '示例学员' }] };
        if (payload.action === 'listPackages') return { ok: true, packages: [] };
        return { ok: true };
      },
      ensureRole: () => true,
      isRealAdmin: () => true,
      canWriteTeacherActions: () => app.globalData.previewRole === 'teacher' && app.globalData.dataMode === 'demo' && Boolean(app.globalData.previewTeacherId),
      formatDateTime: value => value,
      STATUS_MAP: {},
      TYPE_MAP: {},
      PKG_STATUS_MAP: {}
    };
    return originalLoad.call(this, request, parent, isMain);
  };
  const absolute = path.join(root, relativePath);
  delete require.cache[require.resolve(absolute)];
  require(absolute);
  return {
    definition, app, calls, wxApi,
    getModal: () => modalOptions,
    restore() {
      Module._load = originalLoad;
      global.Page = originalPage;
      global.getApp = originalGetApp;
      global.wx = originalWx;
      delete require.cache[require.resolve(absolute)];
    }
  };
}

function pageInstance(definition) {
  return {
    ...definition,
    data: { ...definition.data },
    setData(patch, callback) { Object.assign(this.data, patch); if (callback) callback(); }
  };
}

test('teacher demo preview can accept bookings and submit teacher-gift records while real preview cannot', async () => {
  const demo = loadTeacherPage('miniprogram/pages/teacher/bookings/index.js', 'demo');
  try {
    const page = pageInstance(demo.definition);
    page.onShow();
    assert.equal(page.data.canWriteTeacherActions, true);
    await page.onAccept({ currentTarget: { dataset: { id: 'booking-demo' } } });
    assert.equal(demo.calls.some(x => x.payload.action === 'respondBooking'), true);

    page.data = {
      ...page.data,
      logMode: 'courtesy',
      courtesyStudentId: 'student-demo',
      courtesyRequestId: 'request-demo',
      courseDate: '2026-12-30',
      courtesySubject: '数学',
      courtesyHours: 1,
      form: { dateDuration:'2026-12-30 · 1小时', knowledgePoints:'示例知识点', performanceTags:['专注认真'], performanceNote:'课堂表现良好', weakPoints:'基础概念需巩固', homework:'完成练习', nextPlan:'下次复习', replayLink:'https://meeting.tencent.com/dm/demo' }
    };
    await page.onSubmitLog();
    assert.equal(demo.calls.some(x => x.payload.action === 'createCourtesyLesson'), true);
  } finally {
    demo.restore();
  }

  const real = loadTeacherPage('miniprogram/pages/teacher/bookings/index.js', 'real');
  try {
    const page = pageInstance(real.definition);
    page.onShow();
    assert.equal(page.data.canWriteTeacherActions, false);
    await page.onAccept({ currentTarget: { dataset: { id: 'booking-real' } } });
    page.data = { ...page.data, logMode: 'courtesy', courtesyStudentId: 'student-real', courtesyRequestId: 'request-real', courseDate: '2026-12-30', form: {} };
    await page.onSubmitLog();
    assert.equal(real.calls.some(x => ['respondBooking', 'createCourtesyLesson'].includes(x.payload.action)), false);
  } finally {
    real.restore();
  }
});

test('teacher demo preview can request package close while real preview remains read-only', async () => {
  const demo = loadTeacherPage('miniprogram/pages/teacher/packages/index.js', 'demo');
  try {
    const page = pageInstance(demo.definition);
    page.onShow();
    assert.equal(page.data.canWriteTeacherActions, true);
    page.onRequestClose({ currentTarget: { dataset: { id: 'package-demo' } } });
    const modal = demo.getModal();
    assert.equal(Boolean(modal), true);
    await modal.success({ confirm: true });
    assert.equal(demo.calls.some(x => x.payload.action === 'requestClosePackage'), true);
  } finally {
    demo.restore();
  }

  const real = loadTeacherPage('miniprogram/pages/teacher/packages/index.js', 'real');
  try {
    const page = pageInstance(real.definition);
    page.onShow();
    assert.equal(page.data.canWriteTeacherActions, false);
    page.onRequestClose({ currentTarget: { dataset: { id: 'package-real' } } });
    assert.equal(real.getModal(), null);
    assert.equal(real.calls.some(x => x.payload.action === 'requestClosePackage'), false);
  } finally {
    real.restore();
  }
});
