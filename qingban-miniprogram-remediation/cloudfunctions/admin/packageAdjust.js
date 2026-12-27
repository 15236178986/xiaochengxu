'use strict';

// 正课课时手工调整（可增可减）的纯计算与校验。
// 只有管理员可调用；调整必须留痕，且不得使剩余课时为负。
const MAX_STEP = 200;
const MIN_REASON_LENGTH = 2;

function validateAdjustment(input = {}) {
  const delta = Number(input.delta);
  if (!Number.isInteger(delta) || delta === 0) throw new Error('调整节数必须是非零整数（可正可负）');
  if (Math.abs(delta) > MAX_STEP) throw new Error(`单次调整不得超过 ${MAX_STEP} 节`);
  const reason = String(input.reason || '').trim();
  if (reason.length < MIN_REASON_LENGTH) throw new Error('正课课时调整必须填写原因（至少 2 个字）');
  if (reason.length > 200) throw new Error('调整原因不得超过 200 字');
  return { delta, reason };
}

function assertExpectedTotal(pkg, expectTotalLessons) {
  if (expectTotalLessons === undefined || expectTotalLessons === null || expectTotalLessons === '') return;
  const expected = Number(expectTotalLessons);
  if (!Number.isInteger(expected)) throw new Error('期望总课时格式不正确');
  if (expected !== Number(pkg.totalLessons || 0)) throw new Error('课时已被其他人调整，请刷新后重试');
}

function computeAdjustment(pkg, delta) {
  if (!pkg) throw new Error('课时包不存在');
  const totalBefore = Number(pkg.totalLessons || 0);
  const used = Number(pkg.usedLessons || 0);
  const pending = Number(pkg.pendingLessons || 0);
  const remainingBefore = Number(pkg.remainingLessons || 0);
  const totalAfter = totalBefore + delta;
  if (totalAfter < 0) throw new Error('调整后总课时不能为负数');
  if (totalAfter < used + pending) throw new Error(`调整后总课时（${totalAfter}）不能少于已消课 ${used} 节 + 待确认 ${pending} 节`);
  const remainingAfter = totalAfter - used - pending;
  return { totalBefore, totalAfter, remainingBefore, remainingAfter, used, pending, delta, drift: remainingAfter - (remainingBefore + delta) };
}

function buildAdjustRecord(pkg, delta, reason, operatorId, nowIso) {
  const calc = computeAdjustment(pkg, delta);
  return {
    calc,
    record: {
      action: delta > 0 ? 'admin_adjust_lessons_increase' : 'admin_adjust_lessons_decrease',
      by: operatorId, at: nowIso, reason, delta,
      totalBefore: calc.totalBefore, totalAfter: calc.totalAfter,
      remainingBefore: calc.remainingBefore, remainingAfter: calc.remainingAfter,
      used: calc.used, pending: calc.pending
    }
  };
}

module.exports = { validateAdjustment, assertExpectedTotal, computeAdjustment, buildAdjustRecord, MAX_STEP };
