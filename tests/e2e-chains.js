'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('PASS:', name);
  } catch (err) {
    failed += 1;
    console.error('FAIL:', name, '->', err && err.message ? err.message : err);
  }
}

// ==========================================
// In-memory mock for wx-server-sdk (CloudBase)
// ==========================================
function createMockDb(seed = {}) {
  const store = {};
  let seq = 1;
  for (const [col, docs] of Object.entries(seed)) {
    store[col] = docs.map((d) => Object.assign({ _id: d._id || (col + '_' + (seq++)) }, d));
  }
  function ensureCol(name) {
    if (!store[name]) store[name] = [];
    return store[name];
  }
  function matchQuery(doc, q) {
    if (!q || typeof q !== 'object') return true;
    for (const [k, v] of Object.entries(q)) {
      if (v === undefined) continue;
      if (doc[k] !== v) return false;
    }
    return true;
  }
  function makeQuery(col, filter, lim) {
    return {
      limit(n) { return makeQuery(col, filter, n); },
      async get() {
        let rows = ensureCol(col).filter((d) => matchQuery(d, filter));
        if (lim !== null) rows = rows.slice(0, lim);
        return { data: rows.map((r) => JSON.parse(JSON.stringify(r))) };
      },
      async update({ data }) {
        let updated = 0;
        for (const r of ensureCol(col)) {
          if (matchQuery(r, filter)) {
            Object.assign(r, data);
            updated += 1;
          }
        }
        return { stats: { updated } };
      }
    };
  }
  return {
    _store: store,
    collection(name) {
      return {
        where(q) { return makeQuery(name, q, null); },
        limit(n) { return makeQuery(name, {}, n); },
        async get() { return makeQuery(name, {}, null).get(); },
        doc(id) {
          return {
            async get() {
              const found = ensureCol(name).find((d) => d._id === id);
              return { data: found ? JSON.parse(JSON.stringify(found)) : null };
            },
            async update({ data }) {
              const found = ensureCol(name).find((d) => d._id === id);
              if (found) Object.assign(found, data);
              return { stats: { updated: found ? 1 : 0 } };
            }
          };
        },
        async add({ data }) {
          const id = data._id || (name + '_' + (seq++));
          const copy = Object.assign({ _id: id }, JSON.parse(JSON.stringify(data)));
          ensureCol(name).push(copy);
          return { _id: id };
        }
      };
    }
  };
}

function loadCloudFunction(serviceName, mockDb, getWXContextImpl) {
  const originalLoad = Module._load;
  const cfPath = path.join(ROOT, 'cloudfunctions', serviceName, 'index.js');
  delete require.cache[require.resolve(cfPath)];
  Module._load = function (request, parent, isMain) {
    if (request === 'wx-server-sdk') {
      return {
        DYNAMIC_CURRENT_ENV: 'test',
        init() {},
        database() { return mockDb; },
        getWXContext() { return getWXContextImpl ? getWXContextImpl() : { OPENID: '' }; }
      };
    }
    return originalLoad.apply(this, arguments);
  };
  try {
    return require(cfPath);
  } finally {
    Module._load = originalLoad;
  }
}

async function runRealModeTests() {
  console.log('\n--- REAL (CloudBase) MODE E2E CHAINS ---');
  const db = createMockDb({
    accounts: [
      { _id: 'acc_adm', accountId: 'adm_1', name: '管理员', role: 'admin', isRealAdmin: true, status: 'active', openidHash: 'ox_adm', dataMode: 'real', isDeleted: false },
      { _id: 'acc_tch', accountId: 'tch_1', name: '林知夏', role: 'teacher', isRealAdmin: false, status: 'active', openidHash: 'ox_tch', dataMode: 'real', isDeleted: false },
      { _id: 'acc_stu', accountId: 'stu_1', name: '王乐乐', role: 'student', isRealAdmin: false, status: 'active', openidHash: 'ox_stu', dataMode: 'real', isDeleted: false }
    ],
    teachers: [
      {
        _id: 'tch_doc_1', teacherId: 'tch_1', name: '林知夏', school: '清华',
        subjects: ['数学'], status: 'published', listed: true, level: 'B', internalLevel: 'B',
        giftQuota: 2, giftQuotaHours: 2, highlights: [], cases: [], videos: [],
        dataMode: 'real', classificationPool: 'real', isDeleted: false
      },
      {
        _id: 'tch_doc_unc', teacherId: 'tch_unc', name: '待分类老师',
        subjects: ['物理'], status: 'published', listed: true,
        dataMode: 'unclassified', classificationPool: 'unclassified', isDeleted: false
      }
    ],
    students: [
      { _id: 'stu_doc_1', studentId: 'stu_1', name: '王乐乐', status: 'active', compensationCredits: 0, dataMode: 'real', isDeleted: false }
    ],
    lessonPackages: [
      {
        _id: 'pkg_doc_1', packageId: 'pkg_1', studentId: 'stu_1', teacherId: 'tch_1',
        subject: '数学', status: 'active', initialLessons: 10, totalLessons: 10,
        remainingLessons: 10, usedLessons: 0, giftCredits: 0, frozen: false,
        dataMode: 'real', classificationPool: 'real', isDeleted: false
      }
    ],
    bookings: [],
    receipts: [],
    complaints: [],
    compensationRequests: [],
    trialConversions: [
      { _id: 'conv_1', teacherId: 'tch_1', studentId: 'stu_1', converted: true, conversionStatus: 'converted', dataMode: 'real', isDeleted: false }
    ],
    inviteCodes: [],
    operationHistory: []
  });

  const adminCaller = { accountId: 'adm_1', name: '管理员', role: 'admin', isRealAdmin: true, boundDataMode: 'real', status: 'active' };
  const teacherCaller = { accountId: 'tch_1', name: '林知夏', role: 'teacher', isRealAdmin: false, boundDataMode: 'real', status: 'active' };
  const studentCaller = { accountId: 'stu_1', name: '王乐乐', role: 'student', isRealAdmin: false, boundDataMode: 'real', status: 'active' };

  // 1. Security check: __testCaller is blocked when QB_ALLOW_TEST_CALLER is unset
  delete process.env.QB_ALLOW_TEST_CALLER;
  const secDataSvc = loadCloudFunction('dataService', db, () => ({ OPENID: '' }));
  const secRes = await secDataSvc.main({ action: 'getOverview', __testCaller: adminCaller });
  await test('REAL security: __testCaller rejected when QB_ALLOW_TEST_CALLER is unset', async () => {
    assert.strictEqual(secRes.ok, false);
    assert.strictEqual(secRes.code, 'FORBIDDEN');
  });

  // Enable test caller for remaining simulated E2E chain steps
  process.env.QB_ALLOW_TEST_CALLER = '1';
  const teacherSvc = loadCloudFunction('teacherService', db);
  const studentSvc = loadCloudFunction('studentService', db);
  const bookingSvc = loadCloudFunction('bookingService', db);
  const dataSvc = loadCloudFunction('dataService', db);
  const complaintSvc = loadCloudFunction('complaintService', db);

  // 2. Teacher edits highlights + cases -> Student getTeacherDetail sees exact values
  await test('REAL chain: teacher updates highlights & cases -> student sees exact updates', async () => {
    const upd = await teacherSvc.main({
      action: 'updateTeacherProfile',
      __testCaller: teacherCaller,
      dataMode: 'real',
      profile: {
        education: '清华大学研二',
        highlights: ['提分 25 分', '擅长压轴题'],
        cases: [{ studentTag: '初三逆袭', outcome: '70 → 95' }],
        videos: [{ title: '试讲精选', url: 'https://meeting.tencent.com/v1' }]
      }
    });
    assert.strictEqual(upd.ok, true);
    const det = await teacherSvc.main({
      action: 'getTeacherDetail',
      teacherId: 'tch_1',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(det.ok, true);
    assert.deepStrictEqual(det.data.teacher.highlights, ['提分 25 分', '擅长压轴题']);
    assert.strictEqual(det.data.teacher.cases[0].studentTag, '初三逆袭');
    assert.strictEqual(det.data.teacher.cases[0].outcome, '70 → 95');
  });

  // 3. Student requests trial -> Teacher accepts (accept: true) -> flat submitReceipt -> replays visible -> confirm normal deducts package
  let bkgId = '';
  await test('REAL chain: booking -> accept -> flat receipt -> replay visible -> normal confirm deducts credit', async () => {
    const req = await bookingSvc.main({
      action: 'requestBooking',
      teacherId: 'tch_1',
      subject: '数学',
      type: 'trial',
      preferredTime: '周六 10:00',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(req.ok, true);
    bkgId = req.data.bookingId;

    const acc = await bookingSvc.main({
      action: 'respondBookingRequest',
      bookingId: bkgId,
      accept: true,
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(acc.ok, true);
    assert.strictEqual(acc.data.status, 'confirmed');

    const rcp = await bookingSvc.main({
      action: 'submitReceipt',
      bookingId: bkgId,
      replayUrl: 'https://meeting.tencent.com/replay-real-1',
      replayExtractCode: 'QB99',
      classFeedback: '状态很好',
      classInfo: '试课·一次函数',
      classDate: '2026-12-30',
      durationMinutes: 60,
      studentPerformance: '积极互动',
      homework: '复习讲义 1-3 题',
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(rcp.ok, true);

    const listRes = await bookingSvc.main({
      action: 'listBookings',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    const bkg = listRes.data.find((b) => b.bookingId === bkgId);
    assert.strictEqual(bkg.replayUrl, 'https://meeting.tencent.com/replay-real-1');
    assert.strictEqual(bkg.replayExtractCode, 'QB99');
    assert.ok(bkg.replayExpiresAt > Date.now());

    const conf = await bookingSvc.main({
      action: 'confirmReceiptChoice',
      choice: 'normal',
      bookingId: bkgId,
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(conf.ok, true);
    assert.strictEqual(conf.data.remainingLessons, 9);

    const pkgDoc = db._store.lessonPackages.find((p) => p.packageId === 'pkg_1');
    assert.strictEqual(pkgDoc.remainingLessons, 9);
    assert.strictEqual(pkgDoc.usedLessons, 1);
  });

  // 4. Teacher can list own linked students
  await test('REAL chain: teacher lists linked students with totalLessons & converted', async () => {
    const res = await studentSvc.main({
      action: 'listStudents',
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.data.length, 1);
    assert.strictEqual(res.data[0].studentId, 'stu_1');
    assert.strictEqual(res.data[0].totalLessons, 10);
    assert.strictEqual(res.data[0].converted, true);
  });

  // 5. Compensation request -> Admin approves -> BOTH compensationCredits & package.giftCredits increase
  await test('REAL chain: teacher submits compensation -> admin approves -> compensationCredits & giftCredits increase', async () => {
    const sub = await teacherSvc.main({
      action: 'submitCompensationRequest',
      studentId: 'stu_1',
      studentName: '王乐乐',
      hours: 2,
      reason: '断网补课',
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(sub.ok, true);
    const app = await dataSvc.main({
      action: 'approveCompensationRequest',
      requestId: sub.data.requestId,
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(app.ok, true);
    assert.strictEqual(app.data.compensationCredits, 2);
    assert.strictEqual(app.data.giftCredits, 2);
  });

  // 6. dataService: listPoolRecords -> migrateRecordPool -> undoOperation reverts record
  await test('REAL chain: dataService listPoolRecords -> migrate -> undo reverts record', async () => {
    const listed = await dataSvc.main({
      action: 'listPoolRecords',
      pool: 'unclassified',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(listed.ok, true);
    const rec = listed.data.find((r) => r.recordId === 'tch_doc_unc');
    assert.ok(rec, 'unclassified teacher should appear');

    const m1 = await dataSvc.main({
      action: 'migrateRecordPool',
      recordId: rec.recordId,
      targetPool: 'demo',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(m1.ok, true);
    assert.strictEqual(db._store.teachers.find((t) => t._id === 'tch_doc_unc').classificationPool, 'demo');

    const m2 = await dataSvc.main({
      action: 'migrateRecordPool',
      collection: 'teachers',
      docId: rec.recordId,
      toPool: 'real',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(m2.ok, true);
    assert.strictEqual(db._store.teachers.find((t) => t._id === 'tch_doc_unc').classificationPool, 'real');

    const logs = await dataSvc.main({
      action: 'listOperationLogs',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    const lastMigLog = logs.data.find((l) => l.action === 'record_pool_migrate' && l.targetId === 'tch_doc_unc' && l.afterSummary && l.afterSummary.classificationPool === 'real');
    assert.ok(lastMigLog, 'should find migration log');

    const undone = await dataSvc.main({
      action: 'undoOperation',
      logId: lastMigLog.logId,
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(undone.ok, true);
    assert.strictEqual(db._store.teachers.find((t) => t._id === 'tch_doc_unc').classificationPool, 'demo');
  });

  // 7. Complaint undo works
  await test('REAL chain: complaint handle -> undo reverts complaint to pending', async () => {
    const sub = await complaintSvc.main({
      action: 'submitComplaint',
      bookingId: bkgId,
      teacherId: 'tch_1',
      issueDescription: '测试回执反馈',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(sub.ok, true);
    const hdl = await complaintSvc.main({
      action: 'handleComplaint',
      complaintId: sub.data.complaintId,
      status: 'resolved',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(hdl.ok, true);
    const logs = await dataSvc.main({ action: 'listOperationLogs', __testCaller: adminCaller, dataMode: 'real' });
    const cmpLog = logs.data.find((l) => l.action === 'complaint_handle' && l.targetId === sub.data.complaintId);
    assert.ok(cmpLog);
    const undone = await dataSvc.main({ action: 'undoOperation', logId: cmpLog.logId, __testCaller: adminCaller, dataMode: 'real' });
    assert.strictEqual(undone.ok, true);
    assert.strictEqual(db._store.complaints.find((c) => c.complaintId === sub.data.complaintId).status, 'pending');
  });

  // 8. Admin teachers: setGiftQuota, toggleListed, updateTeacherLevel
  await test('REAL chain: admin teachers setGiftQuota, toggleListed, updateTeacherLevel', async () => {
    const qRes = await teacherSvc.main({ action: 'setGiftQuota', teacherId: 'tch_1', giftQuota: 5, __testCaller: adminCaller, dataMode: 'real' });
    assert.strictEqual(qRes.ok, true);
    assert.strictEqual(qRes.data.giftQuotaHours, 5);
    assert.strictEqual(qRes.data.giftQuota, 5);

    const lRes = await teacherSvc.main({ action: 'updateTeacherStatus', teacherId: 'tch_1', listed: false, __testCaller: adminCaller, dataMode: 'real' });
    assert.strictEqual(lRes.ok, true);
    assert.strictEqual(lRes.data.listed, false);

    const lvRes = await teacherSvc.main({ action: 'updateTeacherLevel', teacherId: 'tch_1', level: 'A', __testCaller: adminCaller, dataMode: 'real' });
    assert.strictEqual(lvRes.ok, true);
    assert.strictEqual(lvRes.data.level, 'A');
    assert.strictEqual(lvRes.data.internalLevel, 'A');
  });

  await test('REAL P0: decline booking without reason fails, with reason succeeds', async () => {
    const bReq = await bookingSvc.main({
      action: 'requestBooking',
      teacherId: 'tch_1',
      subject: '数学',
      type: 'trial',
      preferredTime: '周三 18:00',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(bReq.ok, true);
    const bId = bReq.data.bookingId;

    const badDecline = await bookingSvc.main({
      action: 'respondBookingRequest',
      bookingId: bId,
      accept: false,
      decision: 'decline',
      reason: '',
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(badDecline.ok, false);

    const goodDecline = await bookingSvc.main({
      action: 'respondBookingRequest',
      bookingId: bId,
      accept: false,
      decision: 'decline',
      reason: '时间冲突',
      __testCaller: teacherCaller,
      dataMode: 'real'
    });
    assert.strictEqual(goodDecline.ok, true);
  });

  await test('REAL P0: listOperationLogs returns Chinese module & summary and filters by moduleFilter', async () => {
    const allLogs = await dataSvc.main({
      action: 'listOperationLogs',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(allLogs.ok, true);
    assert.ok(allLogs.data.length > 0);
    assert.ok(allLogs.data.every((l) => l.module && l.summary && l.actionLabel));

    const cmpLogs = await dataSvc.main({
      action: 'listOperationLogs',
      moduleFilter: '投诉处理',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(cmpLogs.ok, true);
    assert.ok(cmpLogs.data.every((l) => l.module === '投诉处理'));
  });

  await test('REAL P0: getReplayAccess distinguishes active vs expired (+7d)', async () => {
    const oldSentAt = Date.now() - 10 * 24 * 3600 * 1000;
    const oldExpiresAt = oldSentAt + 7 * 24 * 3600 * 1000;
    await db.collection('receipts').add({
      data: {
        receiptId: 'rcp_exp_test',
        bookingId: 'bkg_exp_test', isDeleted: false,
        dataMode: 'real',
        replayUrl: 'https://meeting.tencent.com/expired',
        replayExtractCode: 'ABCD',
        confirmedSentAt: oldSentAt,
        replayExpiresAt: oldExpiresAt
      }
    });
    const expRes = await bookingSvc.main({
      action: 'getReplayAccess',
      receiptId: 'rcp_exp_test',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(expRes.ok, true);
    assert.strictEqual(expRes.data.accessible, false);
    assert.strictEqual(expRes.data.expired, true);

    await db.collection('receipts').add({
      data: {
        receiptId: 'rcp_act_test',
        bookingId: 'bkg_act_test', isDeleted: false,
        dataMode: 'real',
        replayUrl: 'https://meeting.tencent.com/active',
        replayExtractCode: '1234',
        confirmedSentAt: Date.now() - 1000,
        replayExpiresAt: Date.now() + 6 * 24 * 3600 * 1000
      }
    });
    const actRes = await bookingSvc.main({
      action: 'getReplayAccess',
      receiptId: 'rcp_act_test',
      __testCaller: studentCaller,
      dataMode: 'real'
    });
    assert.strictEqual(actRes.ok, true);
    assert.strictEqual(actRes.data.accessible, true);
    assert.strictEqual(actRes.data.expired, false);
    assert.strictEqual(actRes.data.extractCode, '1234');
  });

  await test('REAL P0: getConfig / updateConfig and HTTPS check on wecomQrUrl', async () => {
    const get1 = await dataSvc.main({
      action: 'getConfig',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(get1.ok, true);
    assert.ok(get1.data.trialCap > 0);

    const badUrl = await dataSvc.main({
      action: 'updateConfig',
      wecomQrUrl: 'http://insecure.example.com/qr.png',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(badUrl.ok, false);

    const upd = await dataSvc.main({
      action: 'updateConfig',
      trialCap: 8,
      autoConfirmHours: 48,
      wecomQrUrl: 'https://example.com/qr.png',
      __testCaller: adminCaller,
      dataMode: 'real'
    });
    assert.strictEqual(upd.ok, true);
    assert.strictEqual(upd.data.trialCap, 8);
    assert.strictEqual(upd.data.autoConfirmHours, 48);
  });
}

async function runDemoModeTests() {
  console.log('\n--- DEMO MODE E2E CHAINS ---');
  const mem = {};
  global.wx = {
    getStorageSync(k) { return mem[k]; },
    setStorageSync(k, v) { mem[k] = v; }
  };
  const demoStorePath = path.join(ROOT, 'miniprogram/utils/demoStore.js');
  delete require.cache[require.resolve(demoStorePath)];
  const ds = require(demoStorePath);

  await test('DEMO: unknown action fails loudly instead of silently returning ok:true', () => {
    const res = ds.handle('dataService', { action: 'nonExistentAction' });
    assert.strictEqual(res.ok, false);
    assert.ok(String(res.error || '').includes('未知操作'));
  });

  await test('DEMO chain: teacher updates highlights & cases -> student sees exact updates', () => {
    const upd = ds.handle('teacherService', {
      action: 'updateTeacherProfile',
      teacherId: 'tch_demo_001',
      profile: {
        highlights: ['提分 30 分'],
        cases: [{ studentTag: '高一逆袭', outcome: '65 → 95' }]
      }
    });
    assert.strictEqual(upd.ok, true);
    const det = ds.handle('teacherService', { action: 'getTeacherDetail', teacherId: 'tch_demo_001' });
    assert.deepStrictEqual(det.data.teacher.highlights, ['提分 30 分']);
    assert.strictEqual(det.data.teacher.cases[0].studentTag, '高一逆袭');
  });

  await test('DEMO chain: trial booking -> accept -> flat receipt -> normal confirm deducts credit', () => {
    const beforePkg = ds.handle('studentService', { action: 'getStudentDetail', studentId: 'stu_demo_001' }).data.packages[0];
    const beforeRem = beforePkg.remainingLessons;

    const req = ds.handle('bookingService', { action: 'requestBooking', teacherId: 'tch_demo_001', subject: '数学', type: 'trial', preferredTime: '周日' });
    assert.strictEqual(req.ok, true);
    const bId = req.data.bookingId;
    assert.strictEqual(req.data.type, 'trial');

    const acc = ds.handle('bookingService', { action: 'respondBookingRequest', bookingId: bId, accept: true });
    assert.strictEqual(acc.ok, true);
    assert.strictEqual(acc.data.status, 'confirmed');

    const rcp = ds.handle('bookingService', {
      action: 'submitReceipt',
      bookingId: bId,
      replayUrl: 'https://meeting.tencent.com/demo-r',
      replayExtractCode: 'D123',
      classFeedback: '表现优秀',
      classInfo: '函数专题',
      classDate: '2026-12-30',
      durationMinutes: 60,
      studentPerformance: '专注',
      homework: '3道题'
    });
    assert.strictEqual(rcp.ok, true);
    assert.strictEqual(rcp.data.classInfo, '函数专题');
    assert.strictEqual(rcp.data.durationMinutes, 60);

    const conf = ds.handle('bookingService', { action: 'confirmReceiptChoice', choice: 'normal', bookingId: bId });
    assert.strictEqual(conf.ok, true);
    const afterPkg = ds.handle('studentService', { action: 'getStudentDetail', studentId: 'stu_demo_001' }).data.packages[0];
    assert.strictEqual(afterPkg.remainingLessons, beforeRem - 1);
  });

  await test('DEMO chain: complaint from receipt creates complaint record visible in listComplaints', () => {
    const req = ds.handle('bookingService', { action: 'requestBooking', teacherId: 'tch_demo_001', subject: '数学', type: 'regular', preferredTime: '周一' });
    assert.strictEqual(req.ok, true);
    assert.strictEqual(req.data.type, 'regular');
    const bId = req.data.bookingId;
    ds.handle('bookingService', { action: 'respondBookingRequest', bookingId: bId, accept: true });
    ds.handle('bookingService', { action: 'submitReceipt', bookingId: bId, replayUrl: 'https://meeting.tencent.com/r2', classFeedback: 'ok', classInfo: 'c', classDate: '2026-12-30', durationMinutes: 60, studentPerformance: 'ok', homework: 'hw' });
    const cmp = ds.handle('bookingService', { action: 'confirmReceiptChoice', choice: 'complaint', bookingId: bId, issueDescription: '回放打不开' });
    assert.strictEqual(cmp.ok, true);
    const list = ds.handle('complaintService', { action: 'listComplaints' }).data;
    assert.ok(list.some((c) => c.bookingId === bId && c.issueDescription === '回放打不开'));
  });

  await test('DEMO chain: compensation approval updates both compensationCredits and package giftCredits', () => {
    const beforeStu = ds.handle('studentService', { action: 'getStudentDetail', studentId: 'stu_demo_001' }).data;
    const beforeComp = beforeStu.student.compensationCredits;
    const beforeGift = beforeStu.packages[0].giftCredits;

    const sub = ds.handle('teacherService', { action: 'submitCompensationRequest', teacherId: 'tch_demo_001', studentId: 'stu_demo_001', hours: 2, reason: '补课测试' });
    const app = ds.handle('dataService', { action: 'approveCompensationRequest', requestId: sub.data.requestId });
    assert.strictEqual(app.ok, true);

    const afterStu = ds.handle('studentService', { action: 'getStudentDetail', studentId: 'stu_demo_001' }).data;
    assert.strictEqual(afterStu.student.compensationCredits, beforeComp + 2);
    assert.strictEqual(afterStu.packages[0].giftCredits, beforeGift + 2);
  });

  await test('DEMO chain: pool migrate -> undoOperation actually rolls back classificationPool', () => {
    const m = ds.handle('dataService', { action: 'migrateRecordPool', recordId: 'pr_unc_001', targetPool: 'real' });
    assert.strictEqual(m.ok, true);
    const afterMig = ds.handle('dataService', { action: 'listPoolRecords', pool: 'real' }).data;
    assert.ok(afterMig.some((r) => r.recordId === 'pr_unc_001'));

    const logs = ds.handle('dataService', { action: 'listOperationLogs' }).data;
    const log = logs.find((l) => l.targetId === 'pr_unc_001' && l.undoable);
    assert.ok(log);
    const u = ds.handle('dataService', { action: 'undoOperation', logId: log.logId });
    assert.strictEqual(u.ok, true);

    const afterUndo = ds.handle('dataService', { action: 'listPoolRecords', pool: 'unclassified' }).data;
    assert.ok(afterUndo.some((r) => r.recordId === 'pr_unc_001'));
  });

  await test('DEMO P0: decline booking without reason fails, with reason succeeds', () => {
    const req = ds.handle('bookingService', { action: 'requestBooking', teacherId: 'tch_demo_001', subject: '数学', type: 'trial', preferredTime: '周四' });
    assert.strictEqual(req.ok, true);
    const bad = ds.handle('bookingService', { action: 'respondBookingRequest', bookingId: req.data.bookingId, accept: false, decision: 'decline', reason: '' });
    assert.strictEqual(bad.ok, false);
    const ok = ds.handle('bookingService', { action: 'respondBookingRequest', bookingId: req.data.bookingId, accept: false, decision: 'decline', reason: '临时有事' });
    assert.strictEqual(ok.ok, true);
  });

  await test('DEMO P0: listOperationLogs filters by Chinese moduleFilter', () => {
    const all = ds.handle('dataService', { action: 'listOperationLogs' });
    assert.strictEqual(all.ok, true);
    assert.ok(all.data.length > 0);
    const filtered = ds.handle('dataService', { action: 'listOperationLogs', moduleFilter: '数据管理' });
    assert.strictEqual(filtered.ok, true);
    assert.ok(filtered.data.every((l) => l.module === '数据管理'));
  });

  await test('DEMO P0: getReplayAccess returns active vs expired state', () => {
    const list = ds.handle('bookingService', { action: 'listReceipts' }).data;
    if (list && list.length > 0) {
      const r = list[0];
      const res = ds.handle('bookingService', { action: 'getReplayAccess', receiptId: r.receiptId || r.bookingId, bookingId: r.bookingId });
      assert.strictEqual(res.ok, true);
      assert.strictEqual(typeof res.data.accessible, 'boolean');
      assert.strictEqual(typeof res.data.expired, 'boolean');
    }
  });

  await test('DEMO P0: getConfig / updateConfig enforces HTTPS wecomQrUrl', () => {
    const c1 = ds.handle('dataService', { action: 'getConfig' });
    assert.strictEqual(c1.ok, true);
    const bad = ds.handle('dataService', { action: 'updateConfig', wecomQrUrl: 'http://bad.example/qr.png' });
    assert.strictEqual(bad.ok, false);
    const good = ds.handle('dataService', { action: 'updateConfig', trialCap: 7, wecomQrUrl: 'https://good.example/qr.png' });
    assert.strictEqual(good.ok, true);
    assert.strictEqual(good.data.trialCap, 7);
  });
}

(async () => {
  await runRealModeTests();
  await runDemoModeTests();
  console.log(`\nE2E Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
})();
