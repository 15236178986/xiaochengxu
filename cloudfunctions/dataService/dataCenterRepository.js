'use strict';

async function fetchAllModeRecords(db, collectionName, {
  batchSize = 500,
  filterDeleted = true,
  dataMode = 'real'
} = {}) {
  const safeBatchSize = Math.min(1000, Math.max(1, Math.floor(Number(batchSize) || 500)));
  const rows = [];
  let lastId = '';
  while (true) {
    if (dataMode !== 'real' && dataMode !== 'demo') throw new Error('无效的数据模式');
    const where = { dataMode };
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

async function fetchAllRealRecords(db, collectionName, options = {}) {
  return fetchAllModeRecords(db, collectionName, Object.assign({}, options, { dataMode: 'real' }));
}

async function loadDataCenterSnapshot(db, options = {}) {
  const dataMode = options.dataMode === 'demo' ? 'demo' : 'real';
  const readMode = (collectionName, extra = {}) => fetchAllModeRecords(db, collectionName, Object.assign({}, options, extra, { dataMode }));
  const [students, teachers, packages, bookings, receipts, operationHistory, complaints] = await Promise.all([
    readMode('students'),
    readMode('teachers'),
    readMode('lessonPackages'),
    readMode('bookings'),
    readMode('receipts'),
    readMode('operationHistory', { filterDeleted: false }),
    readMode('complaints')
  ]);
  return { students, teachers, packages, bookings, receipts, operationHistory, complaints };
}

module.exports = {
  fetchAllRecords,
  fetchAllModeRecords,
  fetchAllRealRecords,
  loadDataCenterSnapshot
};
