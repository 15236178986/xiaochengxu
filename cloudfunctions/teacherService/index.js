'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = event.__testCaller || { role: h.ROLES.ADMIN, isRealAdmin: true, accountId: 'adm_demo_001', name: '管理员' };
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    if (action === 'listTeachers') {
      const tab = event.tab === 'review' ? 'review' : 'normal';
      const query = h.buildDataModeQuery({}, dataMode);
      const res = await db.collection('teachers').where(query).get();
      let list = res.data || [];
      if (caller.role === h.ROLES.STUDENT) {
        list = list.filter((t) => t.status === 'published');
      } else if (tab === 'review') {
        list = list.filter((t) => t.status === 'pending_review' || t.reviewStatus === 'pending');
      } else {
        list = list.filter((t) => t.status !== 'pending_review');
      }
      if (event.subject) {
        list = list.filter((t) => Array.isArray(t.subjects) && t.subjects.includes(event.subject));
      }
      if (event.keyword) {
        const kw = String(event.keyword).trim().toLowerCase();
        list = list.filter((t) => String(t.name || '').toLowerCase().includes(kw) || String(t.school || '').toLowerCase().includes(kw));
      }
      return {
        ok: true,
        dataMode,
        data: h.sanitizeListForClient(list, caller.role).map((t) => Object.assign({}, t, {
          videoStrategy: h.resolveVideoJumpStrategy(t.trialVideoUrl || (t.videos && t.videos[0] && t.videos[0].url)),
          avatarFallback: h.buildEmptyStatePrompt('avatar', t.name),
          wecomEmpty: h.buildEmptyStatePrompt('wecom_qr')
        }))
      };
    }

    if (action === 'updateTeacherStatus') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const status = event.status;
      if (!['published', 'hidden', 'disabled', 'pending_review'].includes(status)) {
        return { ok: false, error: '无效的教师状态' };
      }
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      const tch = res.data[0];
      await db.collection('teachers').doc(tch._id).update({ data: { status, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: `teacher_status_${status}`,
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          before: { status: tch.status },
          after: { status },
          undoable: true
        })
      });
      return { ok: true, data: { teacherId, status } };
    }

    if (action === 'updateTeacherLevel') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const level = String(event.level || '').toUpperCase();
      if (!h.TEACHER_LEVELS.includes(level)) return { ok: false, error: '等级必须为 A/B/C/D' };
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      const tch = res.data[0];
      await db.collection('teachers').doc(tch._id).update({ data: { internalLevel: level, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'teacher_level_update',
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          before: { internalLevel: tch.internalLevel },
          after: { internalLevel: level },
          undoable: true
        })
      });
      return { ok: true, data: { teacherId, internalLevel: level } };
    }

    if (action === 'setGiftQuota') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const giftQuotaHours = Number(event.giftQuotaHours);
      if (!Number.isFinite(giftQuotaHours) || giftQuotaHours < 0) return { ok: false, error: '赠课额度须为非负数字' };
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      const tch = res.data[0];
      await db.collection('teachers').doc(tch._id).update({ data: { giftQuotaHours, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'teacher_gift_quota_update',
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          before: { giftQuotaHours: tch.giftQuotaHours },
          after: { giftQuotaHours },
          undoable: true
        })
      });
      return { ok: true, data: { teacherId, giftQuotaHours } };
    }

    if (action === 'updateTeacherProfile') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const teacherId = caller.role === h.ROLES.TEACHER ? caller.accountId : String(event.teacherId || '').trim();
      if (!teacherId) return { ok: false, error: '缺少老师编号' };
      const check = h.validateTeacherShowcase(event.profile || {});
      if (!check.valid) {
        return { ok: false, code: 'INVALID_TEACHER_PROFILE', error: check.errors.join('；') };
      }
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      const tch = res.data[0];
      const nextFields = Object.assign({}, check.normalized, {
        trialVideoUrl: check.normalized.videos[0] ? check.normalized.videos[0].url : (tch.trialVideoUrl || ''),
        updatedAt: Date.now()
      });
      await db.collection('teachers').doc(tch._id).update({ data: nextFields });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'teacher_profile_update',
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          before: {
            education: tch.education || '',
            experienceSummary: tch.experienceSummary || '',
            teachingStyle: tch.teachingStyle || '',
            availableSlots: tch.availableSlots || ''
          },
          after: {
            education: nextFields.education,
            experienceSummary: nextFields.experienceSummary,
            teachingStyle: nextFields.teachingStyle,
            availableSlots: nextFields.availableSlots
          },
          undoable: true
        })
      });
      return { ok: true, data: Object.assign({}, tch, nextFields) };
    }

    if (action === 'toggleConversionStatus') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const teacherId = caller.role === h.ROLES.TEACHER ? caller.accountId : String(event.teacherId || '').trim();
      const studentId = String(event.studentId || '').trim();
      if (!teacherId || !studentId) return { ok: false, error: '缺少老师或学生编号' };
      const converted = Boolean(event.converted);
      const conversionStatus = converted ? h.CONVERSION_STATUS.CONVERTED : h.CONVERSION_STATUS.FOLLOWING;
      const now = Date.now();
      const res = await db.collection('trialConversions').where(h.buildDataModeQuery({ teacherId, studentId }, dataMode)).limit(1).get();
      const beforeConverted = res.data && res.data.length > 0 ? Boolean(res.data[0].converted) : false;
      if (res.data && res.data.length > 0) {
        await db.collection('trialConversions').doc(res.data[0]._id).update({
          data: { converted, conversionStatus, updatedAt: now }
        });
      } else {
        await db.collection('trialConversions').add({
          data: { teacherId, studentId, converted, conversionStatus, dataMode, isDeleted: false, createdAt: now, updatedAt: now }
        });
      }
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: converted ? 'teacher_mark_converted' : 'teacher_unmark_converted',
          targetType: 'conversion',
          targetId: `${teacherId}_${studentId}`,
          dataMode,
          before: { converted: beforeConverted },
          after: { converted },
          undoable: true
        })
      });
      return { ok: true, data: { teacherId, studentId, converted, conversionStatus } };
    }

    if (action === 'submitCompensationRequest') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const check = h.validateCompensationRequest(event);
      if (!check.valid) {
        return { ok: false, code: 'COMPENSATION_FIELDS_REQUIRED', error: `请补充：${check.missingFields.join('、')}` };
      }
      const now = Date.now();
      const doc = {
        requestId: `comp_${now}_${Math.floor(Math.random() * 10000)}`,
        teacherId: caller.role === h.ROLES.TEACHER ? caller.accountId : String(event.teacherId || caller.accountId),
        teacherName: caller.name || '老师',
        studentId: check.normalized.studentId,
        bookingId: check.normalized.bookingId,
        hours: check.normalized.hours,
        reason: check.normalized.reason,
        status: h.COMPENSATION_STATUS.PENDING,
        rejectReason: '',
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      await db.collection('compensationRequests').add({ data: doc });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'compensation_submit',
          targetType: 'compensationRequest',
          targetId: doc.requestId,
          dataMode,
          after: { studentId: doc.studentId, hours: doc.hours, status: doc.status }
        })
      });
      return { ok: true, data: doc };
    }

    if (action === 'withdrawCompensationRequest') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const requestId = String(event.requestId || '').trim();
      const res = await db.collection('compensationRequests').where(h.buildDataModeQuery({ requestId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到补课申请' };
      const reqDoc = res.data[0];
      if (caller.role === h.ROLES.TEACHER && reqDoc.teacherId !== caller.accountId) {
        return { ok: false, code: 'FORBIDDEN', error: '仅可撤回本人提交的补课申请' };
      }
      if (reqDoc.status !== h.COMPENSATION_STATUS.PENDING) {
        return { ok: false, error: '仅待审批的补课申请可撤回' };
      }
      await db.collection('compensationRequests').doc(reqDoc._id).update({
        data: { status: h.COMPENSATION_STATUS.WITHDRAWN, updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'compensation_withdraw',
          targetType: 'compensationRequest',
          targetId: requestId,
          dataMode,
          before: { status: reqDoc.status },
          after: { status: h.COMPENSATION_STATUS.WITHDRAWN }
        })
      });
      return { ok: true, data: { requestId, status: h.COMPENSATION_STATUS.WITHDRAWN } };
    }

    if (action === 'listMyCompensationRequests') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const extra = caller.role === h.ROLES.TEACHER ? { teacherId: caller.accountId } : {};
      const res = await db.collection('compensationRequests').where(h.buildDataModeQuery(extra, dataMode)).get();
      return { ok: true, dataMode, data: res.data || [] };
    }

    if (action === 'softDeleteTeacher') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      await db.collection('teachers').doc(res.data[0]._id).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'teacher_delete',
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          before: { isDeleted: false },
          after: { isDeleted: true },
          undoable: true
        })
      });
      return { ok: true, data: { teacherId, isDeleted: true } };
    }

    if (action === 'restoreTeacher') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode, true)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      await db.collection('teachers').doc(res.data[0]._id).update({ data: { isDeleted: false, deletedAt: null, updatedAt: Date.now() } });
      return { ok: true, data: { teacherId, isDeleted: false } };
    }

    if (action === 'getTeacherDetail') {
      const teacherId = String(event.teacherId || '').trim();
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到老师' };
      const tch = h.sanitizeForClient(res.data[0], caller.role);
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ teacherId }, dataMode)).get();
      const rcpRes = await db.collection('receipts').where(h.buildDataModeQuery({ teacherId }, dataMode)).get();
      return {
        ok: true,
        data: {
          teacher: Object.assign({}, tch, {
            videoStrategy: h.resolveVideoJumpStrategy(tch.trialVideoUrl || (tch.videos && tch.videos[0] && tch.videos[0].url)),
            avatarFallback: h.buildEmptyStatePrompt('avatar', tch.name),
            wecomEmpty: h.buildEmptyStatePrompt('wecom_qr')
          }),
          bookings: h.sanitizeListForClient(bkgRes.data || [], caller.role),
          receipts: h.sanitizeListForClient(rcpRes.data || [], caller.role)
        }
      };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
