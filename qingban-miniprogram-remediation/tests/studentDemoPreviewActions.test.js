const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const root = path.join(__dirname, '..');

function loadPage(relativePath, { dataMode = 'real', admin = true } = {}) {
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalGetApp = global.getApp;
  const originalWx = global.wx;
  const originalSetInterval = global.setInterval;
  const originalClearInterval = global.clearInterval;
  const calls = [];
  const app = { globalData: { dataMode, user: { role: admin ? 'admin' : 'student' }, previewRole: admin ? 'student' : '' } };
  const wxApi = {
    showToast() {}, showModal() {}, reLaunch() {}, navigateTo() {}, navigateBack() {},
    cloud: { getTempFileURL: async () => ({ fileList: [] }) }
  };
  let definition;
  global.Page = value => { definition = value; };
  global.getApp = () => app;
  global.wx = wxApi;
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') return {
      callCloud: async (name, payload) => {
        calls.push({ name, payload });
        if (payload.action === 'getTeacherDetail') return {
          ok: true,
          teacher: { _id: 'teacher-demo', name: '示例教师', subjects: ['数学'], availableSlots: [], portfolioImages: [], portfolioVideos: [] },
          activePackages: [],
          quota: { trialUsedCount: 0, trialQuota: 1, managementGiftQuota: 1, trialCap: 6 }
        };
        if (payload.action === 'listMyBookings') return { ok: true, bookings: [] };
        if (payload.action === 'createBooking') return { ok: true, bookingId: 'booking-demo' };
        return { ok: true };
      },
      ensureRole: () => true,
      isRealAdmin: () => admin,
      formatDateTime: value => value,
      STATUS_MAP: {},
      TYPE_MAP: {}
    };
    if (request === '../../../utils/schedule') return { getDefaultScheduledAt: () => '2026-12-30T10:00:00.000Z' };
    if (request === '../../../utils/videoPlayback') return { resolvePortfolioVideos: rows => rows || [], getPortfolioVideos: teacher => teacher.portfolioVideos || [] };
    if (request === '../../../utils/cloudMedia') return { resolveCloudMedia: async rows => rows || [] };
    if (request === '../../../utils/parentDeadline') return { getParentDeadlineMs: () => null, isParentConfirmAvailable: () => true };
    if (request === '../../../utils/bookingPresentation') return { getBookingPresentation: () => ({ timeline: [], statusLabel: '待老师接课', statusTone: 'muted' }) };
    return originalLoad.call(this, request, parent, isMain);
  };
  const absolute = path.join(root, relativePath);
  delete require.cache[require.resolve(absolute)];
  require(absolute);
  return {
    definition, app, calls, wxApi,
    activate() { global.getApp = () => app; global.wx = wxApi; },
    restore() {
      Module._load = originalLoad;
      global.Page = originalPage;
      global.getApp = originalGetApp;
      global.wx = originalWx;
      global.setInterval = originalSetInterval;
      global.clearInterval = originalClearInterval;
      delete require.cache[require.resolve(absolute)];
    }
  };
}

function instance(definition) {
  return {
    ...definition,
    data: { ...definition.data },
    setData(patch, callback) { Object.assign(this.data, patch); if (callback) callback(); }
  };
}

test('student teacher detail enables booking actions only in demo admin preview or normal student mode', async () => {
  const demo = loadPage('miniprogram/pages/student/detail/index.js', { dataMode: 'demo', admin: true });
  const real = loadPage('miniprogram/pages/student/detail/index.js', { dataMode: 'real', admin: true });
  const student = loadPage('miniprogram/pages/student/detail/index.js', { dataMode: 'real', admin: false });
  try {
    const demoPage = instance(demo.definition);
    const realPage = instance(real.definition);
    const studentPage = instance(student.definition);
    demo.activate(); demoPage.onLoad({ teacherId: 'teacher-demo' });
    real.activate(); realPage.onLoad({ teacherId: 'teacher-real' });
    student.activate(); studentPage.onLoad({ teacherId: 'teacher-real' });
    assert.equal(demoPage.data.canWriteStudentActions, true);
    assert.equal(demoPage.data.isDemoPreview, true);
    assert.equal(realPage.data.canWriteStudentActions, false);
    assert.equal(studentPage.data.canWriteStudentActions, true);
  } finally { demo.restore(); real.restore(); student.restore(); }
});

test('student demo preview can submit a booking through the normal detail-page action', async () => {
  const loaded = loadPage('miniprogram/pages/student/detail/index.js', { dataMode: 'demo', admin: true });
  const oldTimeout = global.setTimeout;
  global.setTimeout = callback => { callback(); return 1; };
  try {
    const page = instance(loaded.definition);
    page.data = { ...page.data, teacherId: 'teacher-demo', canBook:true, selectedSubject: '数学', bookingType: 'trial', scheduledAt: '2026-12-30T10:00:00.000Z' };
    await page.onSubmitBooking();
    assert.equal(loaded.calls.some(item => item.payload.action === 'createBooking' && item.payload.teacherId === 'teacher-demo'), true);
  } finally { global.setTimeout = oldTimeout; loaded.restore(); }
});

test('student bookings page enables cancel and confirm controls only for demo preview or normal student mode', () => {
  const demo = loadPage('miniprogram/pages/student/bookings/index.js', { dataMode: 'demo', admin: true });
  const real = loadPage('miniprogram/pages/student/bookings/index.js', { dataMode: 'real', admin: true });
  try {
    const demoPage = instance(demo.definition);
    const realPage = instance(real.definition);
    demo.activate(); demoPage.onShow();
    real.activate(); realPage.onShow();
    assert.equal(demoPage.data.canWriteStudentActions, true);
    assert.equal(demoPage.data.isDemoPreview, true);
    assert.equal(realPage.data.canWriteStudentActions, false);
  } finally { demo.restore(); real.restore(); }
});

test('student detail and bookings templates bind actions to the resolved write permission', () => {
  const detail = fs.readFileSync(path.join(root, 'miniprogram/pages/student/detail/index.wxml'), 'utf8');
  const bookings = fs.readFileSync(path.join(root, 'miniprogram/pages/student/bookings/index.wxml'), 'utf8');
  assert.match(detail, /wx:if="{{canWriteStudentActions}}"/);
  assert.match(bookings, /wx:if="{{canWriteStudentActions && \(item\.status === 'pending_teacher' \|\| item\.status === 'confirmed'\)}}"/);
  assert.match(bookings, /canWriteStudentActions && item\.canConfirm/);
});
