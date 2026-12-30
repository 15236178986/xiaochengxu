'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = await h.resolveCallerContext(cloud, db, event);
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    if (action === 'requestBooking') {
      h.assertRole(caller, [h.ROLES.STUDENT, h.ROLES.ADMIN]);
      const studentId = caller.role === h.ROLES.STUDENT ? caller.accountId : String(event.studentId || '').trim();
      const teacherId = String(event.teacherId || '').trim();
      const subject = String(event.subject || '').trim();
      const preferredTime = String(event.preferredTime || '').trim();
      const rawType = event.type || event.courseType;
      const type = rawType === h.BOOKING_REQUEST_TYPES.REGULAR ? h.BOOKING_REQUEST_TYPES.REGULAR : h.BOOKING_REQUEST_TYPES.TRIAL;

      let converted = Boolean(event.converted);
      let regularCredits = Number(event.regularCredits || 0);
      let usedTrialCount = Number(event.usedTrialCount || 0);

      if (type === h.BOOKING_REQUEST_TYPES.REGULAR) {
        const convRes = await db.collection('trialConversions').where(h.buildDataModeQuery({ teacherId, studentId }, dataMode)).limit(1).get();
        if (convRes.data && convRes.data.length > 0) {
          converted = Boolean(convRes.data[0].converted);
        }
        const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ teacherId, studentId, status: h.PACKAGE_STATUS.ACTIVE }, dataMode)).get();
        regularCredits = (pkgRes.data || []).reduce((sum, p) => sum + Number(p.remainingLessons || 0), 0);
      } else {
        const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ studentId, type: h.BOOKING_REQUEST_TYPES.TRIAL }, dataMode)).get();
        usedTrialCount = (bkgRes.data || []).length;
      }

      const check = h.validateBookingRequest({ type, teacherId, subject, preferredTime, converted, regularCredits, usedTrialCount });
      if (!check.valid) {
        return { ok: false, code: check.code, error: check.reason };
      }

      const now = Date.now();
      const doc = {
        bookingId: `bkg_${now}_${Math.floor(Math.random() * 10000)}`,
        studentId,
        teacherId,
        subject,
        type: check.type,
        courseType: check.type,
        preferredTime,
        note: String(event.note || '').trim(),
        status: h.BOOKING_STATUS.PENDING_TEACHER,
        classFinished: false,
        consumptionConfirmed: false,
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      await db.collection('bookings').add({ data: doc });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'booking_request',
          targetType: 'booking',
          targetId: doc.bookingId,
          dataMode,
          after: { teacherId, studentId, type: doc.type, status: doc.status }
        })
      });
      return { ok: true, data: h.sanitizeForClient(doc, caller.role) };
    }

    if (action === 'respondBookingRequest') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const bookingId = String(event.bookingId || '').trim();
      const decision = event.decision
        ? (event.decision === 'accept' ? 'accept' : 'decline')
        : (event.accept === true ? 'accept' : 'decline');
      const declineReason = String(event.reason || '').trim();
      if (decision === 'decline' && !declineReason) {
        return { ok: false, error: '婉拒时请填写原因' };
      }
      const res = await db.collection('bookings').where(h.buildDataModeQuery({ bookingId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到约课申请' };
      const bkg = res.data[0];
      if (caller.role === h.ROLES.TEACHER && bkg.teacherId !== caller.accountId) {
        return { ok: false, code: 'FORBIDDEN', error: '仅可处理指派给本人的约课申请' };
      }
      const nextStatus = decision === 'accept' ? h.BOOKING_STATUS.CONFIRMED : h.BOOKING_STATUS.DECLINED;
      await db.collection('bookings').doc(bkg._id).update({
        data: { status: nextStatus, declineReason: decision === 'decline' ? declineReason : '', updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: decision === 'accept' ? 'booking_accept' : 'booking_decline',
          targetType: 'booking',
          targetId: bookingId,
          dataMode,
          before: { status: bkg.status },
          after: { status: nextStatus, reason: declineReason }
        })
      });
      return { ok: true, data: { bookingId, status: nextStatus, declineReason } };
    }

    if (action === 'submitReceipt') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const rcp = event.receipt && typeof event.receipt === 'object'
        ? event.receipt
        : {
            bookingId: event.bookingId,
            teacherId: event.teacherId,
            studentId: event.studentId,
            replayUrl: event.replayUrl,
            replayExtractCode: event.replayExtractCode,
            classFeedback: event.classFeedback,
            classInfo: event.classInfo,
            classDate: event.classDate,
            durationMinutes: event.durationMinutes,
            studentPerformance: event.studentPerformance,
            homework: event.homework
          };
      const validation = h.validateTeacherReceiptInput(rcp);
      if (!validation.valid) {
        return {
          ok: false,
          code: 'RECEIPT_FIELDS_REQUIRED',
          error: `以下回执项为必填：${validation.missingFields.join('、')}`
        };
      }
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ bookingId: rcp.bookingId }, dataMode)).limit(1).get();
      const bkg = (bkgRes.data && bkgRes.data[0]) || null;
      const resolvedTeacherId = rcp.teacherId || (bkg && bkg.teacherId) || caller.accountId;
      const resolvedStudentId = rcp.studentId || (bkg && bkg.studentId) || '';
      const now = Date.now();
      const confirmedSentAt = now;
      const replayExpiresAt = h.calcReplayExpiry(confirmedSentAt);
      const replayUrl = String(rcp.replayUrl).trim();
      const replayExtractCode = String(rcp.replayExtractCode || '').trim();
      const receiptDoc = {
        receiptId: `rcp_${now}_${Math.floor(Math.random() * 10000)}`,
        bookingId: rcp.bookingId,
        teacherId: resolvedTeacherId,
        studentId: resolvedStudentId,
        replayUrl,
        replayExtractCode,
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
      if (bkg && bkg._id) {
        await db.collection('bookings').doc(bkg._id).update({
          data: {
            status: h.BOOKING_STATUS.RECEIPT_SENT,
            classFinished: true,
            receiptId: receiptDoc.receiptId,
            replayUrl,
            replayExtractCode,
            replayExpiresAt,
            classFeedback: receiptDoc.classFeedback,
            classInfo: receiptDoc.classInfo,
            classDate: receiptDoc.classDate,
            durationMinutes: receiptDoc.durationMinutes,
            studentPerformance: receiptDoc.studentPerformance,
            homework: receiptDoc.homework,
            receiptConfirmedSentAt: confirmedSentAt,
            autoConfirmAt: confirmedSentAt + h.AUTO_CONFIRM_MS,
            updatedAt: now
          }
        });
      }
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

    if (action === 'confirmReceiptChoice') {
      const check = h.validateReceiptConfirmationChoice(caller, event);
      if (!check.valid) {
        return {
          ok: false,
          code: 'RECEIPT_CHOICE_INVALID',
          error: `请补充：${check.missingFields.join('、')}`
        };
      }
      const { bookingId, receiptId, teacherId, issueDescription } = check.normalized;
      const now = Date.now();
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ bookingId }, dataMode)).limit(1).get();
      if (!bkgRes.data || bkgRes.data.length === 0) return { ok: false, error: '未找到约课记录' };
      const bkg = bkgRes.data[0];

      if (check.choice === h.RECEIPT_CHOICES.NORMAL) {
        const alreadyConfirmed = bkg.consumptionConfirmed === true || bkg.status === h.BOOKING_STATUS.COMPLETED;
        let deductedPackageId = '';
        let nextRemaining = null;
        if (!alreadyConfirmed) {
          const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({
            studentId: bkg.studentId,
            teacherId: bkg.teacherId,
            status: h.PACKAGE_STATUS.ACTIVE
          }, dataMode)).get();
          const activePkgs = (pkgRes.data || []).filter((p) => !p.frozen && Number(p.remainingLessons || 0) > 0);
          const matchPkg = activePkgs.find((p) => p.subject === bkg.subject) || activePkgs[0];
          if (matchPkg && matchPkg._id) {
            deductedPackageId = matchPkg.packageId || '';
            nextRemaining = Math.max(0, Number(matchPkg.remainingLessons || 0) - 1);
            const nextUsed = Number(matchPkg.usedLessons || 0) + 1;
            await db.collection('lessonPackages').doc(matchPkg._id).update({
              data: { remainingLessons: nextRemaining, usedLessons: nextUsed, updatedAt: now }
            });
          }
        }
        await db.collection('bookings').doc(bkg._id).update({
          data: { status: h.BOOKING_STATUS.COMPLETED, consumptionConfirmed: true, receiptChoice: 'normal', confirmedAt: now, updatedAt: now }
        });
        await db.collection('operationHistory').add({
          data: h.buildOperationLog({
            actor: caller,
            action: 'receipt_confirm_normal',
            targetType: 'booking',
            targetId: bookingId,
            dataMode,
            after: { receiptChoice: 'normal', status: h.BOOKING_STATUS.COMPLETED, deductedPackageId, remainingLessons: nextRemaining }
          })
        });
        return { ok: true, idempotent: alreadyConfirmed, data: { bookingId, choice: 'normal', status: h.BOOKING_STATUS.COMPLETED, deductedPackageId, remainingLessons: nextRemaining } };
      }

      const cmpDoc = {
        complaintId: `cmp_${now}_${Math.floor(Math.random() * 10000)}`,
        studentId: caller.accountId,
        bookingId,
        receiptId: receiptId || bkg.receiptId || '',
        teacherId: teacherId || bkg.teacherId || '',
        issueDescription,
        status: h.COMPLAINT_STATUS.PENDING,
        adminReply: '',
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      await db.collection('complaints').add({ data: cmpDoc });
      await db.collection('bookings').doc(bkg._id).update({
        data: { status: 'disputed', receiptChoice: 'complaint', linkedComplaintId: cmpDoc.complaintId, updatedAt: now }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'receipt_confirm_complaint',
          targetType: 'complaint',
          targetId: cmpDoc.complaintId,
          dataMode,
          after: { bookingId, receiptId: cmpDoc.receiptId, teacherId: cmpDoc.teacherId }
        })
      });
      return { ok: true, data: { bookingId, choice: 'complaint', complaint: cmpDoc } };
    }

    if (action === 'getReplayAccess') {
      const receiptId = String(event.receiptId || '').trim();
      const bookingId = String(event.bookingId || '').trim();
      const query = receiptId ? { receiptId } : { bookingId };
      const res = await db.collection('receipts').where(h.buildDataModeQuery(query, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到回执记录' };
      const rcp = res.data[0];
      const access = h.isReplayAccessible(rcp);
      if (!access.accessible) {
        return { ok: true, data: { accessible: false, expired: true, reason: access.reason, expiresAt: access.expiresAt, url: '', extractCode: '' } };
      }
      return {
        ok: true,
        data: {
          accessible: true,
          expired: false,
          expiresAt: access.expiresAt,
          url: rcp.replayUrl || '',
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
