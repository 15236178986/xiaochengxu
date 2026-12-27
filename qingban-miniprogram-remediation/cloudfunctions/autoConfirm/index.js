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

function isDemoRecord(row) {
  return Boolean(row && (
    row.isDemo === true ||
    row.isExample === true ||
    row.isTest === true ||
    row.dataOrigin === 'demo'
  ));
}

async function filterOperationalCandidates(rows) {
  const eligible = [];
  for (const booking of rows) {
    if (isDemoRecord(booking) || !booking.studentId || !booking.teacherId) continue;
    const studentRes = await db.collection('users').doc(booking.studentId).get();
    const student = studentRes.data;
    if (!student || isDemoRecord(student) || student.role !== 'student') continue;

    if (booking.teacherId) {
      const teacherRes = await db.collection('teachers').doc(booking.teacherId).get();
      const teacher = teacherRes.data;
      if (!teacher || isDemoRecord(teacher) || !teacher.userId) continue;
      const ownerRes = await db.collection('users').doc(teacher.userId).get();
      const owner = ownerRes.data;
      if (!owner || isDemoRecord(owner) || owner.role !== 'teacher' || owner.teacherId !== teacher._id) continue;
    }

    if (booking.packageId) {
      const packageRes = await db.collection('packages').doc(booking.packageId).get();
      const pkg = packageRes.data;
      if (!pkg || isDemoRecord(pkg) || pkg.studentId !== booking.studentId) continue;
      if (booking.teacherId && pkg.teacherId !== booking.teacherId) continue;
    }
    eligible.push(booking);
  }
  return eligible;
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

  const [safeReviewRows, safeParentRows, safeLegacyRows] = await Promise.all([
    filterOperationalCandidates(reviewRows),
    filterOperationalCandidates(parentRows),
    filterOperationalCandidates(legacyRows)
  ]);

  let released = 0;
  let completed = 0;
  let failed = 0;

  for (const booking of safeReviewRows) {
    try {
      if (await flow.releaseExpired(booking._id, nowIso)) released += 1;
    } catch (error) {
      failed += 1;
      console.error('[autoConfirm] release failed', booking._id, error);
    }
  }

  const completionCandidates = [...safeParentRows, ...safeLegacyRows];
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
    skippedNonOperational: reviewRows.length + parentRows.length + legacyRows.length - safeReviewRows.length - safeParentRows.length - safeLegacyRows.length,
    released,
    completed,
    failed,
    executedAt: nowIso
  };
};
