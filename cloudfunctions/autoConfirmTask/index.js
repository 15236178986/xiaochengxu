'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 定时任务：每 5 分钟扫描执行
 * - 48 小时家长超时自动确认消课（即使账号已停用/到期，已上完的课程仍照常执行）
 * - 幂等保护：同一条唯一约课记录最多产生一次有效消课
 */
exports.main = async () => {
  const now = Date.now();
  const res = await db.collection('bookings').where({
    status: h.BOOKING_STATUS.RECEIPT_SENT,
    isDeleted: false
  }).limit(200).get();

  const processed = [];
  const skipped = [];

  for (const bkg of (res.data || [])) {
    if (bkg.consumptionConfirmed === true) {
      skipped.push(bkg.bookingId);
      continue;
    }
    const anchor = bkg.receiptConfirmedSentAt;
    const autoConfirmAt = bkg.autoConfirmAt || (anchor ? anchor + h.AUTO_CONFIRM_MS : null);
    if (!autoConfirmAt || now < autoConfirmAt) {
      continue;
    }
    await db.collection('bookings').doc(bkg._id).update({
      data: {
        status: h.BOOKING_STATUS.COMPLETED,
        consumptionConfirmed: true,
        autoConfirmed: true,
        confirmedAt: now,
        updatedAt: now
      }
    });
    processed.push(bkg.bookingId);
  }

  return {
    ok: true,
    scannedAt: now,
    processedCount: processed.length,
    processed,
    skipped
  };
};
