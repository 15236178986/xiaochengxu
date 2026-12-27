const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const flow = require('./lessonFlow');

async function getAllRows(query, pageSize = 100) {
  const rows = [];
  let offset = 0;
  while (true) {
    const res = await query.skip(offset).limit(pageSize).get();
    const batch = res.data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += batch.length;
  }
  return rows;
}

exports.main = async () => {
  const nowIso = new Date().toISOString();
  const cutoff = new Date(Date.now() - 172800000).toISOString();
  const [reviewRows, parentRows, legacyRows] = await Promise.all([
    getAllRows(db.collection('bookings').where({
      status: 'pending_review',
      reviewDeadlineAt: _.lte(nowIso)
    })),
    getAllRows(db.collection('bookings').where({
      status: 'pending_parent_confirm',
      parentDeadlineAt: _.lte(nowIso)
    })),
    getAllRows(db.collection('bookings').where({
      status: 'pending_confirm',
      submittedAt: _.lte(cutoff)
    }))
  ]);

  let released = 0;
  let completed = 0;
  let failed = 0;

  for (const booking of reviewRows) {
    try {
      if (await flow.releaseExpired(booking._id, nowIso)) released += 1;
    } catch (error) {
      failed += 1;
      console.error('[autoConfirm] release failed', booking._id, error);
    }
  }

  const completionCandidates = [...parentRows, ...legacyRows];
  for (const booking of completionCandidates) {
    try {
      if (await flow.complete(booking._id, 'auto', nowIso)) completed += 1;
    } catch (error) {
      failed += 1;
      console.error('[autoConfirm] completion failed', booking._id, error);
    }
  }

  return {
    ok: true,
    reviewScanned: reviewRows.length,
    parentScanned: parentRows.length,
    legacyScanned: legacyRows.length,
    released,
    completed,
    failed,
    executedAt: nowIso
  };
};
