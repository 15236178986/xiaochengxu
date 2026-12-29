'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchAllRealRecords, fetchAllRecords, loadDataCenterSnapshot } = require('../cloudfunctions/dataService/dataCenterRepository');

function fakeDb(seed) {
  const calls = [];
  const db = {
    command: { gt: value => ({ op: 'gt', value }) },
    collection(name) {
      let query = {};
      let limit = 100;
      return {
        where(value) { query = value; return this; },
        orderBy(field, direction) { this.sortField = field; this.direction = direction; return this; },
        limit(value) { limit = value; return this; },
        async get() {
          calls.push({ name, query, limit });
          let rows = (seed[name] || []).slice();
          if (Object.prototype.hasOwnProperty.call(query, 'dataMode')) rows = rows.filter(row => row.dataMode === query.dataMode);
          if (Object.prototype.hasOwnProperty.call(query, 'isDeleted')) {
            rows = rows.filter(row => row.isDeleted === query.isDeleted);
          }
          const cursor = query._id;
          if (cursor && cursor.op === 'gt') rows = rows.filter(row => row._id > cursor.value);
          rows = rows.slice().sort((a, b) => String(a._id).localeCompare(String(b._id)));
          return { data: rows.slice(0, limit) };
        }
      };
    }
  };
  return { db, calls };
}

test('fetchAllRealRecords uses a cursor and returns every real non-deleted row without truncation', async () => {
  const { db, calls } = fakeDb({
    bookings: [
      { _id: '01', dataMode: 'real', isDeleted: false },
      { _id: '02', dataMode: 'real', isDeleted: false },
      { _id: '03', dataMode: 'demo', isDeleted: false },
      { _id: '04', dataMode: 'real', isDeleted: true },
      { _id: '05', dataMode: 'real', isDeleted: false },
      { _id: '06', dataMode: 'real', isDeleted: false },
      { _id: '07', dataMode: 'real', isDeleted: false }
    ]
  });
  const rows = await fetchAllRealRecords(db, 'bookings', { batchSize: 2 });
  assert.deepEqual(rows.map(row => row._id), ['01', '02', '05', '06', '07']);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].query._id.op, 'gt');
  assert.equal(calls[1].query._id.value, '02');
});

test('operation history real-mode reads do not require an isDeleted field', async () => {
  const { db, calls } = fakeDb({
    operationHistory: [
      { _id: 'l1', dataMode: 'real', action: 'update' },
      { _id: 'l2', dataMode: 'demo', action: 'demo' }
    ]
  });
  const rows = await fetchAllRealRecords(db, 'operationHistory', { filterDeleted: false, batchSize: 10 });
  assert.equal(rows.length, 1);
  assert.equal(Object.hasOwn(calls[0].query, 'isDeleted'), false);
});

test('loadDataCenterSnapshot reads all required collections in real mode', async () => {
  const { db, calls } = fakeDb({});
  const snapshot = await loadDataCenterSnapshot(db, { batchSize: 10 });
  assert.deepEqual(Object.keys(snapshot).sort(), ['bookings', 'complaints', 'operationHistory', 'packages', 'receipts', 'students', 'teachers']);
  assert.deepEqual(calls.map(call => call.name).sort(), ['bookings', 'complaints', 'lessonPackages', 'operationHistory', 'receipts', 'students', 'teachers']);
  assert.ok(calls.every(call => call.query.dataMode === 'real'));
});

test('fetchAllRecords can inventory unclassified records without silently limiting to the first batch', async () => {
  const { db, calls } = fakeDb({
    accounts: [
      { _id: '01', dataMode: 'real', isDeleted: false },
      { _id: '02', dataMode: 'demo', isDeleted: false },
      { _id: '03' },
      { _id: '04' },
      { _id: '05' }
    ]
  });
  const rows = await fetchAllRecords(db, 'accounts', { batchSize: 2 });
  assert.equal(rows.length, 5);
  assert.equal(calls.length, 3);
});

test('loadDataCenterSnapshot can read a selected mode for dashboard previews', async () => {
  const { db, calls } = fakeDb({
    bookings: [
      { _id: 'r1', dataMode: 'real', isDeleted: false },
      { _id: 'd1', dataMode: 'demo', isDeleted: false }
    ]
  });
  const snapshot = await loadDataCenterSnapshot(db, { dataMode: 'demo', batchSize: 10 });
  assert.equal(snapshot.bookings.length, 1);
  assert.equal(snapshot.bookings[0]._id, 'd1');
  assert.ok(calls.every(call => call.query.dataMode === 'demo'));
});
