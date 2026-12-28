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
          videoStrategy: h.resolveVideoJumpStrategy(t.trialVideoUrl),
          avatarFallback: h.buildEmptyStatePrompt('avatar', t.name),
          wecomEmpty: h.buildEmptyStatePrompt('wecom_qr')
        }))
      };
    }

    if (action === 'updateTeacherStatus') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const status = event.status; // published | hidden | disabled
      if (!['published', 'hidden', 'disabled'].includes(status)) {
        return { ok: false, error: '无效的教师状态' };
      }
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到教师' };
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
          after: { status }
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
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到教师' };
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
          after: { internalLevel: level }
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
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到教师' };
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
          after: { giftQuotaHours }
        })
      });
      return { ok: true, data: { teacherId, giftQuotaHours } };
    }

    if (action === 'softDeleteTeacher') {
      h.assertRealAdmin(caller);
      const teacherId = String(event.teacherId || '').trim();
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到教师' };
      await db.collection('teachers').doc(res.data[0]._id).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'teacher_regret_delete',
          targetType: 'teacher',
          targetId: teacherId,
          dataMode,
          after: { isDeleted: true }
        })
      });
      return { ok: true, data: { teacherId, isDeleted: true } };
    }

    if (action === 'getTeacherDetail') {
      const teacherId = String(event.teacherId || '').trim();
      const res = await db.collection('teachers').where(h.buildDataModeQuery({ teacherId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到教师' };
      const tch = h.sanitizeForClient(res.data[0], caller.role);
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ teacherId }, dataMode)).get();
      const rcpRes = await db.collection('receipts').where(h.buildDataModeQuery({ teacherId }, dataMode)).get();
      return {
        ok: true,
        data: {
          teacher: Object.assign({}, tch, {
            videoStrategy: h.resolveVideoJumpStrategy(tch.trialVideoUrl),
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
