'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');
const crypto = require('crypto');
const { buildRegistrationRecords } = require('./registration');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = await h.resolveCallerContext(cloud, db, event);
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    if (action === 'getSession') {
      return {
        ok: true,
        version: h.APP_VERSION,
        dataMode,
        isRealAdmin: caller.isRealAdmin === true || caller.operatorIsRealAdmin === true,
        isAdminPreview: caller.isAdminPreview === true,
        role: caller.role,
        name: caller.name,
        loginAllowed: h.isAccountLoginAllowed(caller),
        videoPlatformAllowlist: h.VIDEO_PLATFORM_ALLOWLIST
      };
    }

    if (action === 'switchView') {
      if (caller.operatorIsRealAdmin !== true || !h.isAccountLoginAllowed(caller)) {
        return { ok: false, code: 'FORBIDDEN', error: '仅有效真实管理员可切换三端视角' };
      }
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
      if (!['teacher', 'student'].includes(event.targetRole)) {
        return { ok: false, code: 'INVALID_TARGET_ROLE', error: '邀请码只能发放给教师或学生' };
      }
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
      if (!code) return { ok: false, code: 'INVITE_CODE_REQUIRED', error: '请输入邀请码' };
      const context = cloud.getWXContext();
      const openid = context && context.OPENID ? String(context.OPENID) : '';
      if (!openid) return { ok: false, code: 'OPENID_REQUIRED', error: '无法取得当前微信身份，请重新进入小程序' };
      if (typeof db.runTransaction !== 'function') {
        return { ok: false, code: 'TRANSACTION_UNAVAILABLE', error: '当前云数据库不支持安全核销事务，未执行注册' };
      }

      const now = Date.now();
      const result = await db.runTransaction(async transaction => {
        const existing = await transaction.collection('accounts')
          .where({ openidHash: openid, isDeleted: false }).limit(1).get();
        if (existing.data && existing.data.length) {
          return { ok: false, code: 'ACCOUNT_ALREADY_BOUND', error: '当前微信已绑定账号，请勿重复注册' };
        }

        const inviteResult = await transaction.collection('inviteCodes')
          .where({ code, status: 'active', isDeleted: false }).limit(1).get();
        if (!inviteResult.data || inviteResult.data.length === 0) {
          return { ok: false, code: 'INVITE_NOT_FOUND', error: '邀请码不存在或已被使用' };
        }
        const invite = inviteResult.data[0];
        if (!h.isInviteCodeValid(invite)) {
          return { ok: false, code: 'INVITE_EXPIRED', error: '邀请码已过期或已作废' };
        }

        const suffix = crypto.randomBytes(4).toString('hex');
        const rolePrefix = invite.targetRole === 'teacher' ? 'tch' : 'stu';
        const accountId = rolePrefix + '_' + now.toString(36) + '_' + suffix;
        const records = buildRegistrationRecords({
          invite,
          openid,
          name: event.name,
          phone: event.phone,
          gradeLevel: event.gradeLevel,
          school: event.school,
          subjects: event.subjects,
          accountId,
          now
        });
        await transaction.collection('accounts').add({ data: records.account });
        await transaction.collection(records.profileCollection).add({ data: records.profile });
        await transaction.collection('inviteCodes').doc(invite._id).update({
          data: { status: 'used', redeemedBy: accountId, redeemedAt: now, updatedAt: now }
        });
        await transaction.collection('operationHistory').add({
          data: h.buildOperationLog({
            actor: {
              accountId,
              name: records.account.name,
              role: records.account.role,
              isRealAdmin: false
            },
            action: 'invite_redeem',
            targetType: 'account',
            targetId: accountId,
            dataMode: records.account.dataMode,
            after: { role: records.account.role, inviteCode: code }
          })
        });
        return {
          ok: true,
          data: {
            accountId,
            role: records.account.role,
            name: records.account.name,
            dataMode: records.account.dataMode,
            profileCollection: records.profileCollection
          }
        };
      });
      return result;
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
