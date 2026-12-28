'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = event.__testCaller || { role: h.ROLES.STUDENT, isRealAdmin: false, accountId: 'stu_demo_001', name: '学生' };
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    if (action === 'submitReceipt') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const validation = h.validateTeacherReceiptInput(event.receipt);
      if (!validation.valid) {
        return {
          ok: false,
          code: 'RECEIPT_FIELDS_REQUIRED',
          error: `以下回执项为必填：${validation.missingFields.join('、')}`
        };
      }
      const rcp = event.receipt;
      const now = Date.now();
      const confirmedSentAt = now;
      const replayExpiresAt = h.calcReplayExpiry(confirmedSentAt); // 回执确认发送时间 + 7 天
      const receiptDoc = {
        receiptId: `rcp_${now}_${Math.floor(Math.random() * 10000)}`,
        bookingId: rcp.bookingId,
        teacherId: rcp.teacherId,
        studentId: rcp.studentId,
        replayUrl: String(rcp.replayUrl).trim(),
        replayExtractCode: String(rcp.replayExtractCode || '').trim(),
        classFeedback: String(rcp.classFeedback).trim(),
        classInfo: String(rcp.classInfo).trim(),
        classDate: String(rcp.classDate).trim(),
        durationMinutes: Number(rcp.durationMinutes),
        studentPerformance: String(rcp.studentPerformance).trim(),
        homework: String(rcp.homework).trim(),
        confirmedSentAt,
        replayExpiresAt,
        status: 'sent',
        dataMode,
        isDeleted: false,
        createdAt: now
      };
      await db.collection('receipts').add({ data: receiptDoc });
      await db.collection('bookings').where(h.buildDataModeQuery({ bookingId: rcp.bookingId }, dataMode)).update({
        data: {
          status: h.BOOKING_STATUS.RECEIPT_SENT,
          classFinished: true,
          receiptId: receiptDoc.receiptId,
          receiptConfirmedSentAt: confirmedSentAt,
          autoConfirmAt: confirmedSentAt + h.AUTO_CONFIRM_MS,
          updatedAt: now
        }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'receipt_confirm_send',
          targetType: 'receipt',
          targetId: receiptDoc.receiptId,
          dataMode,
          after: { bookingId: rcp.bookingId, confirmedSentAt, replayExpiresAt }
        })
      });
      return { ok: true, data: h.sanitizeForClient(receiptDoc, caller.role) };
    }

    if (action === 'getReplayAccess') {
      const receiptId = String(event.receiptId || '').trim();
      const res = await db.collection('receipts').where(h.buildDataModeQuery({ receiptId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到回执记录' };
      const rcp = res.data[0];
      const access = h.isReplayAccessible(rcp);
      if (!access.accessible) {
        return { ok: true, data: { accessible: false, reason: access.reason, expiresAt: access.expiresAt } };
      }
      return {
        ok: true,
        data: {
          accessible: true,
          expiresAt: access.expiresAt,
          videoStrategy: h.resolveVideoJumpStrategy(rcp.replayUrl),
          extractCode: rcp.replayExtractCode || ''
        }
      };
    }

    if (action === 'confirmConsumption') {
      h.assertRole(caller, [h.ROLES.STUDENT, h.ROLES.ADMIN]);
      const bookingId = String(event.bookingId || '').trim();
      const res = await db.collection('bookings').where(h.buildDataModeQuery({ bookingId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到约课记录' };
      const bkg = res.data[0];
      if (bkg.consumptionConfirmed === true || bkg.status === h.BOOKING_STATUS.COMPLETED) {
        return { ok: true, idempotent: true, data: { bookingId, status: h.BOOKING_STATUS.COMPLETED } };
      }
      await db.collection('bookings').doc(bkg._id).update({
        data: {
          status: h.BOOKING_STATUS.COMPLETED,
          consumptionConfirmed: true,
          confirmedAt: Date.now(),
          updatedAt: Date.now()
        }
      });
      return { ok: true, data: { bookingId, status: h.BOOKING_STATUS.COMPLETED } };
    }

    if (action === 'listBookings') {
      const query = h.buildDataModeQuery(
        caller.role === h.ROLES.STUDENT ? { studentId: caller.accountId } :
          caller.role === h.ROLES.TEACHER ? { teacherId: caller.accountId } : {},
        dataMode
      );
      const res = await db.collection('bookings').where(query).get();
      return { ok: true, dataMode, data: h.sanitizeListForClient(res.data || [], caller.role) };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
