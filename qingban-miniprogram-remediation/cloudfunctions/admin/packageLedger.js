function readCount(value, label) {
  const number = Number(value || 0);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(label + '必须是非负整数');
  }
  return number;
}

function assertMode(mode) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
}

function assertActivePackage(pkg, action) {
  if (!pkg) throw new Error('课时包不存在');
  if (pkg.status !== 'active') throw new Error('仅进行中的课时包可以' + action);
}

function getLedger(pkg) {
  const total = readCount(pkg.totalLessons, '总课时');
  const remaining = readCount(pkg.remainingLessons, '剩余课时');
  const pending = readCount(pkg.pendingLessons, '待确认课时');
  const used = readCount(pkg.usedLessons, '已消课时');
  const noShow = readCount(pkg.noShowLessons, '爽约课时');
  const voided = readCount(pkg.voidedLessons, '已作废课时');
  if (total !== remaining + pending + used + noShow + voided) {
    throw new Error('课时账目不平，暂不能调整，请先核对总课时、剩余、待确认、已消、爽约和已作废数量');
  }
  return { total, remaining, pending, used, noShow, voided };
}

function appendHistory(pkg, entry) {
  return [...(Array.isArray(pkg.operationHistory) ? pkg.operationHistory : []), entry];
}

function buildVoidRemainingUpdate(pkg, by, at, mode) {
  assertMode(mode);
  assertActivePackage(pkg, '作废剩余课时');
  const remainingBefore = readCount(pkg.remainingLessons, '剩余课时');
  if (remainingBefore < 1) throw new Error('没有可作废的剩余课时');
  const ledger = getLedger(pkg);
  const voidedAfter = ledger.voided + ledger.remaining;
  return {
    remainingLessons: 0,
    voidedLessons: voidedAfter,
    operationHistory: appendHistory(pkg, {
      action: 'admin_void_remaining_lessons',
      by, at, delta: ledger.remaining,
      remainingBefore: ledger.remaining, remainingAfter: 0,
      voidedBefore: ledger.voided, voidedAfter,
      totalBefore: ledger.total, totalAfter: ledger.total,
      dataMode: mode
    }),
    updatedAt: at
  };
}

function buildAdjustRemainingUpdate(pkg, nextRemainingValue, by, at, mode) {
  assertMode(mode);
  assertActivePackage(pkg, '调整剩余课时');
  const ledger = getLedger(pkg);
  const nextRemaining = Number(nextRemainingValue);
  if (!Number.isSafeInteger(nextRemaining) || nextRemaining < 0) {
    throw new Error('剩余课时必须是非负整数');
  }
  if (nextRemaining === ledger.remaining) throw new Error('剩余课时数量无需调整');
  const delta = nextRemaining - ledger.remaining;
  const totalAfter = ledger.total + delta;
  if (!Number.isSafeInteger(totalAfter) || totalAfter < 0) {
    throw new Error('调整后的总课时不能小于已发生的课时数量');
  }
  return {
    totalLessons: totalAfter,
    remainingLessons: nextRemaining,
    operationHistory: appendHistory(pkg, {
      action: 'admin_adjust_remaining_lessons',
      by, at, delta,
      totalBefore: ledger.total, totalAfter,
      remainingBefore: ledger.remaining, remainingAfter: nextRemaining,
      dataMode: mode
    }),
    updatedAt: at
  };
}

function buildSoftDeleteUpdate(pkg, by, at, mode) {
  assertMode(mode);
  assertActivePackage(pkg, '删除');
  const remaining = readCount(pkg.remainingLessons, '剩余课时');
  const pending = readCount(pkg.pendingLessons, '待确认课时');
  const used = readCount(pkg.usedLessons, '已消课时');
  const noShow = readCount(pkg.noShowLessons, '爽约课时');
  const voided = readCount(pkg.voidedLessons, '已作废课时');
  if (used > 0 || pending > 0 || noShow > 0) {
    throw new Error('存在课程使用记录，不能删除课时包');
  }
  const voidedAfter = voided + remaining;
  return {
    status: 'deleted',
    remainingLessons: 0,
    voidedLessons: voidedAfter,
    deletedAt: at,
    deletedBy: by,
    operationHistory: appendHistory(pkg, {
      action: 'admin_soft_delete',
      by, at,
      statusBefore: pkg.status, statusAfter: 'deleted',
      remainingBefore: remaining, remainingAfter: 0,
      voidedBefore: voided, voidedAfter,
      totalBefore: Number(pkg.totalLessons || 0), totalAfter: Number(pkg.totalLessons || 0),
      dataMode: mode
    }),
    updatedAt: at
  };
}

module.exports = {
  buildVoidRemainingUpdate,
  buildAdjustRemainingUpdate,
  buildSoftDeleteUpdate
};
