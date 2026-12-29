'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createDataServiceHandler } = require('../cloudfunctions/dataService/actions');

const admin = {
  accountId: 'admin-1', name: '管理员', role: 'admin',
  isRealAdmin: true, boundDataMode: 'real', status: 'active'
};

function makeDb(seed = {}) {
  const db = {
    command: { gt: value => ({ op: 'gt', value }) },
    collection(name) {
      let query = {};
      let limit = 100;
      return {
        where(value) { query = value; return this; },
        orderBy() { return this; },
        limit(value) { limit = value; return this; },
        async get() {
          let rows = (seed[name] || []).slice();
          if (query.dataMode) rows = rows.filter(row => row.dataMode === query.dataMode);
          if (Object.hasOwn(query, 'isDeleted')) rows = rows.filter(row => row.isDeleted === query.isDeleted);
          if (query._id && query._id.op === 'gt') rows = rows.filter(row => row._id > query._id.value);
          return { data: rows.sort((a, b) => String(a._id).localeCompare(String(b._id))).slice(0, limit) };
        }
      };
    }
  };
  return db;
}

function seed() {
  return {
    students: [{ _id: 's1doc', studentId: 's1', name: '学员甲', gradeLevel: '高二', dataMode: 'real', isDeleted: false }],
    teachers: [{ _id: 't1doc', teacherId: 't1', name: '教师甲', internalLevel: 'A', dataMode: 'real', isDeleted: false }],
    lessonPackages: [{ _id: 'p1doc', packageId: 'p1', studentId: 's1', teacherId: 't1', totalLessons: 8, remainingLessons: 5, dataMode: 'real', isDeleted: false }],
    bookings: [{ _id: 'b1doc', bookingId: 'b1', studentId: 's1', teacherId: 't1', packageId: 'p1', subject: '数学', status: 'completed', scheduledAt: 1000, completedAt: 2000, dataMode: 'real', isDeleted: false }],
    receipts: [{ _id: 'r1doc', receiptId: 'r1', bookingId: 'b1', durationMinutes: 60, status: 'sent', dataMode: 'real', isDeleted: false }],
    operationHistory: [{ _id: 'l1doc', logId: 'l1', targetType: 'booking', targetId: 'b1', actorName: '管理员', action: 'confirm', dataMode: 'real', createdAt: 3000 }],
    complaints: [{ _id: 'c1doc', complaintId: 'c1', studentId: 's1', status: 'pending', dataMode: 'real', isDeleted: false }]
  };
}

test('getDataCenter returns four category stats, real rows and student/teacher directories', async () => {
  const db = makeDb(seed());
  const handler = createDataServiceHandler({ cloud: { getWXContext: () => ({ OPENID: '' }) }, db, XLSX: null });
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  try {
    const result = await handler({ action: 'getDataCenter', pageType: 'studentOrders', __testCaller: admin });
    assert.equal(result.ok, true);
    assert.equal(result.dataMode, 'real');
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].bookingId, 'b1');
    assert.equal(result.rows[0].receipt.receiptId, 'r1');
    assert.equal(result.studentRows[0].complaintCount, 1);
    assert.equal(result.teacherRows[0].bookingCount, 1);
    assert.equal(result.categoryStats.studentOrders.count, 1);
    assert.equal(result.summary.uniqueOrders, 1);
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('getBookingDetail returns the joined booking, receipt and operation history', async () => {
  const handler = createDataServiceHandler({ cloud: { getWXContext: () => ({ OPENID: '' }) }, db: makeDb(seed()), XLSX: null });
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  try {
    const result = await handler({ action: 'getBookingDetail', bookingId: 'b1', __testCaller: admin });
    assert.equal(result.ok, true);
    assert.equal(result.data.bookingId, 'b1');
    assert.equal(result.data.operationHistory.length, 1);
    assert.equal(result.data.receipt.receiptId, 'r1');
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('forged client administrator identity is rejected outside test mode', async () => {
  const handler = createDataServiceHandler({ cloud: { getWXContext: () => ({ OPENID: '' }) }, db: makeDb(seed()), XLSX: null });
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const result = await handler({ action: 'getDataCenter', pageType: 'studentOrders', __testCaller: admin });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'FORBIDDEN');
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});

test('category and operation-log exports upload real XLSX files and return file IDs', async () => {
  const XLSX = require('../cloudfunctions/dataService/node_modules/xlsx');
  const uploads = [];
  const cloud = {
    getWXContext: () => ({ OPENID: '' }),
    async uploadFile(args) {
      uploads.push(args);
      return { fileID: 'cloud://test/' + uploads.length };
    }
  };
  const handler = createDataServiceHandler({ cloud, db: makeDb(seed()), XLSX });
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  try {
    const category = await handler({ action: 'exportDataCenterXlsx', pageType: 'studentOrders', __testCaller: admin });
    assert.equal(category.ok, true);
    assert.equal(category.fileID, 'cloud://test/1');
    assert.equal(category.rowCount, 1);
    const logs = await handler({ action: 'exportOperationLogsXlsx', __testCaller: admin });
    assert.equal(logs.ok, true);
    assert.equal(logs.fileID, 'cloud://test/2');
    assert.equal(logs.rowCount, 1);
    assert.ok(uploads.every(item => Buffer.isBuffer(item.fileContent)));
  } finally {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  }
});
