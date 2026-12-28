const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const flow = require('./lessonFlow');
const { isDeadlineExpired } = require('./deadlines');
const { filterAutoConfirmCandidates } = require('./dataIsolation');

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
  const nowMs = Date.parse(nowIso);
  const [pendingReviewRows, pendingParentRows, pendingLegacyRows] = await Promise.all([
    getAllRows(db.collection('bookings').where({ status: 'pending_review' })),
    getAllRows(db.collection('bookings').where({ status: 'pending_parent_confirm' })),
    getAllRows(db.collection('bookings').where({ status: 'pending_confirm' }))
  ]);

  // Older records may predate explicit deadline fields. Use submittedAt + 24h/48h
  // only when the explicit deadline is absent; malformed explicit deadlines fail closed.
  const reviewRows = pendingReviewRows.filter(row =>
    isDeadlineExpired(row, 'reviewDeadlineAt', 86400000, nowMs)
  );
  const parentRows = pendingParentRows.filter(row =>
    isDeadlineExpired(row, 'parentDeadlineAt', 172800000, nowMs)
  );
  const legacyRows = pendingLegacyRows.filter(row =>
    isDeadlineExpired(row, 'parentDeadlineAt', 172800000, nowMs)
  );

  const [users, teachers, packages] = await Promise.all([
    getAllRows(db.collection('users')),
    getAllRows(db.collection('teachers')),
    getAllRows(db.collection('packages'))
  ]);
  const relatedData = { users, teachers, packages };
  const safeReviewRows = filterAutoConfirmCandidates(reviewRows, relatedData);
  const safeParentRows = filterAutoConfirmCandidates(parentRows, relatedData);
  const safeLegacyRows = filterAutoConfirmCandidates(legacyRows, relatedData);

  let released = 0;
  let completed = 0;
  let failed = 0;

  for (const mode of ['real', 'demo']) {
    for (const booking of safeReviewRows[mode]) {
      try {
        if (await flow.releaseExpired(booking._id, nowIso, mode)) released += 1;
      } catch (error) {
        failed += 1;
        console.error('[autoConfirm] release failed', booking._id, mode, error);
      }
    }
  }

  for (const mode of ['real', 'demo']) {
    const completionCandidates = [...safeParentRows[mode], ...safeLegacyRows[mode]];
    for (const booking of completionCandidates) {
      try {
        if (await flow.complete(booking._id, 'auto', nowIso, undefined, mode)) completed += 1;
      } catch (error) {
        failed += 1;
        console.error('[autoConfirm] completion failed', booking._id, mode, error);
      }
    }
  }

  return {
    ok: true,
    reviewScanned: pendingReviewRows.length,
    parentScanned: pendingParentRows.length,
    legacyScanned: pendingLegacyRows.length,
    expiredReviewCandidates: reviewRows.length,
    expiredParentCandidates: parentRows.length,
    expiredLegacyCandidates: legacyRows.length,
    eligibleReal: safeReviewRows.real.length + safeParentRows.real.length + safeLegacyRows.real.length,
    eligibleDemo: safeReviewRows.demo.length + safeParentRows.demo.length + safeLegacyRows.demo.length,
    skippedNonOperational: reviewRows.length + parentRows.length + legacyRows.length -
      safeReviewRows.real.length - safeReviewRows.demo.length -
      safeParentRows.real.length - safeParentRows.demo.length -
      safeLegacyRows.real.length - safeLegacyRows.demo.length,
    released,
    completed,
    failed,
    executedAt: nowIso
  };
};
