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
      const check = h.validateComplaintInput(caller, event);
      if (!check.valid) {
        return {
          ok: false,
          code: 'COMPLAINT_BINDING_REQUIRED',
          error: `提交投诉建议必须绑定以下信息：${check.missingFields.join('、')}`
        };
      }
      const now = Date.now();
      const doc = {
        complaintId: `cmp_${now}_${Math.floor(Math.random() * 10000)}`,
        studentId: caller.accountId,
        bookingId: check.normalized.bookingId,
        receiptId: String(event.receiptId || '').trim(),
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

    if (action === 'withdrawComplaint') {
      h.assertRole(caller, [h.ROLES.STUDENT]);
      const complaintId = String(event.complaintId || '').trim();
      const res = await db.collection('complaints').where(h.buildDataModeQuery({ complaintId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到反馈记录' };
      const cmp = res.data[0];
      if (cmp.studentId !== caller.accountId) {
        return { ok: false, code: 'FORBIDDEN', error: '仅可撤回本人提交的反馈' };
      }
      if (cmp.status !== h.COMPLAINT_STATUS.PENDING) {
        return { ok: false, error: '仅待处理的反馈可撤回' };
      }
      await db.collection('complaints').doc(cmp._id).update({
        data: { status: h.COMPLAINT_STATUS.WITHDRAWN, updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'complaint_withdraw',
          targetType: 'complaint',
          targetId: complaintId,
          dataMode,
          before: { status: cmp.status },
          after: { status: h.COMPLAINT_STATUS.WITHDRAWN }
        })
      });
      return { ok: true, data: { complaintId, status: h.COMPLAINT_STATUS.WITHDRAWN } };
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
        return { ok: false, error: '无效的处理状态' };
      }
      const res = await db.collection('complaints').where(h.buildDataModeQuery({ complaintId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到反馈记录' };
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
          after: { status },
          undoable: true
        })
      });
      return { ok: true, data: { complaintId, status } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
