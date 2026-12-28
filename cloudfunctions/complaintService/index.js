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
    if (action === 'submitComplaint') {
      // 仅学生端可发起，强制绑定三要素：bookingId / teacherId / issueDescription
      const check = h.validateComplaintInput(caller, event);
      if (!check.valid) {
        return {
          ok: false,
          code: 'COMPLAINT_BINDING_REQUIRED',
          error: `提交投诉必须绑定以下信息：${check.missingFields.join('、')}`
        };
      }
      const now = Date.now();
      const doc = {
        complaintId: `cmp_${now}_${Math.floor(Math.random() * 10000)}`,
        studentId: caller.accountId,
        bookingId: check.normalized.bookingId,
        teacherId: check.normalized.teacherId,
        issueDescription: check.normalized.issueDescription,
        status: h.COMPLAINT_STATUS.PENDING,
        adminReply: '',
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      await db.collection('complaints').add({ data: doc });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'complaint_submit',
          targetType: 'complaint',
          targetId: doc.complaintId,
          dataMode,
          after: { bookingId: doc.bookingId, teacherId: doc.teacherId }
        })
      });
      return { ok: true, data: h.sanitizeForClient(doc, caller.role) };
    }

    if (action === 'listComplaints') {
      const extra = caller.role === h.ROLES.STUDENT ? { studentId: caller.accountId } : {};
      if (event.status) extra.status = event.status;
      const res = await db.collection('complaints').where(h.buildDataModeQuery(extra, dataMode)).get();
      return { ok: true, dataMode, data: h.sanitizeListForClient(res.data || [], caller.role) };
    }

    if (action === 'handleComplaint') {
      h.assertRealAdmin(caller);
      const { complaintId, status, adminReply } = event;
      if (![h.COMPLAINT_STATUS.PROCESSING, h.COMPLAINT_STATUS.RESOLVED].includes(status)) {
        return { ok: false, error: '无效的投诉处理状态' };
      }
      const res = await db.collection('complaints').where(h.buildDataModeQuery({ complaintId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到投诉记录' };
      const cmp = res.data[0];
      await db.collection('complaints').doc(cmp._id).update({
        data: { status, adminReply: String(adminReply || '').trim(), updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'complaint_handle',
          targetType: 'complaint',
          targetId: complaintId,
          dataMode,
          before: { status: cmp.status },
          after: { status }
        })
      });
      return { ok: true, data: { complaintId, status } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
