'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function getCallerContext(event) {
  const { OPENID } = cloud.getWXContext();
  const res = await db.collection('accounts').where({ openidHash: OPENID || '', isDeleted: false }).limit(1).get();
  if (res.data && res.data.length > 0) {
    const acc = res.data[0];
    return {
      accountId: acc.accountId,
      name: acc.name,
      role: acc.role,
      isRealAdmin: acc.role === h.ROLES.ADMIN && acc.isRealAdmin === true,
      boundDataMode: acc.dataMode || h.DATA_MODES.REAL,
      status: acc.status,
      expiresAt: acc.expiresAt
    };
  }
  return event && event.__testCaller ? event.__testCaller : {
    accountId: 'guest',
    name: '访客',
    role: h.ROLES.STUDENT,
    isRealAdmin: false,
    boundDataMode: h.DATA_MODES.REAL,
    status: 'active',
    expiresAt: null
  };
}

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = await getCallerContext(event);
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    if (action === 'getSession') {
      return {
        ok: true,
        version: h.APP_VERSION,
        dataMode,
        isRealAdmin: caller.isRealAdmin,
        role: caller.role,
        name: caller.name,
        loginAllowed: h.isAccountLoginAllowed(caller),
        videoPlatformAllowlist: h.VIDEO_PLATFORM_ALLOWLIST
      };
    }

    if (action === 'switchView') {
      h.assertRealAdmin(caller);
      const targetRole = [h.ROLES.ADMIN, h.ROLES.TEACHER, h.ROLES.STUDENT].includes(event.viewRole)
        ? event.viewRole
        : h.ROLES.ADMIN;
      return {
        ok: true,
        dataMode,
        activeViewRole: targetRole,
        reuseRealPages: true
      };
    }

    if (action === 'issueInviteCode') {
      h.assertCanIssueOrRedeemInvite({
        actor: caller,
        targetAccountId: event.targetAccountId,
        targetRole: event.targetRole,
        action: 'issue'
      });
      const validDays = Number(event.validDays || 7);
      const now = Date.now();
      const code = `QB-${event.targetRole === 'teacher' ? 'TCH' : 'STU'}-${now.toString(36).toUpperCase().slice(-6)}`;
      const invite = {
        code,
        targetRole: event.targetRole === 'teacher' ? 'teacher' : 'student',
        status: 'active',
        expiresAt: now + validDays * h.DAY_MS,
        issuedBy: caller.accountId,
        redeemedBy: '',
        dataMode,
        isDeleted: false,
        createdAt: now
      };
      await db.collection('inviteCodes').add({ data: invite });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'invite_issue',
          targetType: 'inviteCode',
          targetId: code,
          dataMode,
          after: { targetRole: invite.targetRole, expiresAt: invite.expiresAt }
        })
      });
      return { ok: true, data: invite };
    }

    if (action === 'voidAndReissueInviteCode') {
      h.assertRealAdmin(caller);
      const oldCode = String(event.code || '').trim();
      if (!oldCode) return { ok: false, error: '缺少原邀请码' };
      const res = await db.collection('inviteCodes').where(h.buildDataModeQuery({ code: oldCode }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到原邀请码' };
      const oldDoc = res.data[0];
      await db.collection('inviteCodes').doc(oldDoc._id).update({ data: { status: 'voided', updatedAt: Date.now() } });
      const now = Date.now();
      const validDays = Number(event.validDays || 7);
      const nextCode = `QB-${oldDoc.targetRole === 'teacher' ? 'TCH' : 'STU'}-${now.toString(36).toUpperCase().slice(-6)}`;
      const nextInvite = {
        code: nextCode,
        targetRole: oldDoc.targetRole,
        status: 'active',
        expiresAt: now + validDays * h.DAY_MS,
        issuedBy: caller.accountId,
        redeemedBy: '',
        replacedFrom: oldCode,
        dataMode,
        isDeleted: false,
        createdAt: now
      };
      await db.collection('inviteCodes').add({ data: nextInvite });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'invite_void_reissue',
          targetType: 'inviteCode',
          targetId: nextCode,
          dataMode,
          before: { code: oldCode, status: oldDoc.status },
          after: { code: nextCode, status: 'active' }
        })
      });
      return { ok: true, data: nextInvite };
    }

    if (action === 'redeemInviteCode') {
      h.assertCanIssueOrRedeemInvite({ actor: caller, action: 'redeem' });
      const code = String(event.code || '').trim();
      const res = await db.collection('inviteCodes').where(h.buildDataModeQuery({ code }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '邀请码不存在' };
      const invite = res.data[0];
      if (!h.isInviteCodeValid(invite)) return { ok: false, error: '邀请码已过期或已作废' };
      await db.collection('inviteCodes').doc(invite._id).update({
        data: { status: 'used', redeemedBy: caller.accountId, redeemedAt: Date.now() }
      });
      return { ok: true, data: { targetRole: invite.targetRole, code } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
