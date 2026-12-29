'use strict';

async function fetchAllRealRecords(db, collectionName, {
  batchSize = 500,
  filterDeleted = true
} = {}) {
  const safeBatchSize = Math.min(1000, Math.max(1, Math.floor(Number(batchSize) || 500)));
  const rows = [];
  let lastId = '';
  while (true) {
    const where = { dataMode: 'real' };
    if (filterDeleted) where.isDeleted = false;
    if (lastId) where._id = db.command.gt(lastId);
    const result = await db.collection(collectionName)
      .where(where)
      .orderBy('_id', 'asc')
      .limit(safeBatchSize)
      .get();
    const batch = result && Array.isArray(result.data) ? result.data : [];
    rows.push(...batch);
    if (batch.length < safeBatchSize) break;
    const nextId = batch[batch.length - 1] && batch[batch.length - 1]._id;
    if (!nextId || nextId === lastId) {
      throw new Error(`读取集合 ${collectionName} 时游标未前进，已停止以避免静默漏数`);
    }
    lastId = nextId;
  }
  return rows;
}


async function fetchAllRecords(db, collectionName, {
  batchSize = 500,
  query: baseQuery = {}
} = {}) {
  const safeBatchSize = Math.min(1000, Math.max(1, Math.floor(Number(batchSize) || 500)));
  const rows = [];
  let lastId = '';
  while (true) {
    const where = Object.assign({}, baseQuery || {});
    if (lastId) where._id = db.command.gt(lastId);
    const result = await db.collection(collectionName)
      .where(where)
      .orderBy('_id', 'asc')
      .limit(safeBatchSize)
      .get();
    const batch = result && Array.isArray(result.data) ? result.data : [];
    rows.push(...batch);
    if (batch.length < safeBatchSize) break;
    const nextId = batch[batch.length - 1] && batch[batch.length - 1]._id;
    if (!nextId || nextId === lastId) {
      throw new Error(`盘点集合 ${collectionName} 时游标未前进，已停止以避免静默漏数`);
    }
    lastId = nextId;
  }
  return rows;
}

async function loadDataCenterSnapshot(db, options = {}) {
  const [students, teachers, packages, bookings, receipts, operationHistory, complaints] = await Promise.all([
    fetchAllRealRecords(db, 'students', options),
    fetchAllRealRecords(db, 'teachers', options),
    fetchAllRealRecords(db, 'lessonPackages', options),
    fetchAllRealRecords(db, 'bookings', options),
    fetchAllRealRecords(db, 'receipts', options),
    fetchAllRealRecords(db, 'operationHistory', Object.assign({}, options, { filterDeleted: false })),
    fetchAllRealRecords(db, 'complaints', options)
  ]);
  return { students, teachers, packages, bookings, receipts, operationHistory, complaints };
}

module.exports = {
  fetchAllRecords,
  fetchAllRealRecords,
  loadDataCenterSnapshot
};
