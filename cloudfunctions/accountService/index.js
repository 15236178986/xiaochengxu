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
    h.assertRealAdmin(caller);

    if (action === 'listAccounts') {
      const roleFilter = event.role === h.ROLES.TEACHER || event.role === h.ROLES.STUDENT ? event.role : undefined;
      const query = h.buildDataModeQuery(roleFilter ? { role: roleFilter } : {}, dataMode, Boolean(event.includeDeleted));
      const res = await db.collection('accounts').where(query).get();
      const rows = (res.data || []).map((acc) => {
        const clean = h.sanitizeForClient(acc, h.ROLES.ADMIN);
        clean.expired = h.isAccountExpired(acc);
        clean.loginAllowed = h.isAccountLoginAllowed(acc);
        return clean;
      });
      return { ok: true, dataMode, data: rows };
    }

    if (action === 'getAccountDetail') {
      const accountId = String(event.accountId || '').trim();
      const res = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode, true)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = h.sanitizeForClient(res.data[0], h.ROLES.ADMIN);
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery(
        acc.role === h.ROLES.TEACHER ? { teacherId: accountId } : { studentId: accountId },
        dataMode
      )).get();
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery(
        acc.role === h.ROLES.TEACHER ? { teacherId: accountId } : { studentId: accountId },
        dataMode
      )).get();
      return {
        ok: true,
        data: {
          account: Object.assign({}, acc, {
            expired: h.isAccountExpired(acc),
            loginAllowed: h.isAccountLoginAllowed(acc)
          }),
          packages: pkgRes.data || [],
          bookings: bkgRes.data || []
        }
      };
    }

    if (action === 'disableAccount') {
      const accountId = String(event.accountId || '').trim();
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      if (acc.role === h.ROLES.ADMIN) return { ok: false, error: '管理员账号不可停用' };

      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery(
        acc.role === h.ROLES.TEACHER ? { teacherId: accountId } : { studentId: accountId },
        dataMode
      )).get();
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery(
        acc.role === h.ROLES.TEACHER ? { teacherId: accountId } : { studentId: accountId },
        dataMode
      )).get();

      const effects = h.buildDeactivationEffects({
        accountId,
        role: acc.role,
        bookings: bkgRes.data || [],
        packages: pkgRes.data || []
      });

      await db.collection('accounts').doc(acc._id).update({ data: { status: 'disabled', updatedAt: Date.now() } });
      for (const pkgId of effects.frozenPackageIds) {
        const match = (pkgRes.data || []).find((p) => p.packageId === pkgId);
        if (match && match._id) {
          await db.collection('lessonPackages').doc(match._id).update({ data: { frozen: true, updatedAt: Date.now() } });
        }
      }
      for (const bkgId of effects.cancelledBookingIds) {
        const match = (bkgRes.data || []).find((b) => b.bookingId === bkgId);
        if (match && match._id) {
          await db.collection('bookings').doc(match._id).update({
            data: { status: h.BOOKING_STATUS.CANCELLED, cancelReason: '账号停用自动取消未完课预约', updatedAt: Date.now() }
          });
        }
      }

      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_disable',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { status: acc.status },
          after: Object.assign({ status: 'disabled' }, effects),
          undoable: true
        })
      });
      return { ok: true, data: effects };
    }

    if (action === 'restoreAccount') {
      const accountId = String(event.accountId || '').trim();
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode, true)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      await db.collection('accounts').doc(acc._id).update({ data: { status: 'active', isDeleted: false, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_restore',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { status: acc.status, isDeleted: acc.isDeleted },
          after: { status: 'active', isDeleted: false },
          undoable: true
        })
      });
      return { ok: true, data: { accountId, status: 'active', isDeleted: false } };
    }

    if (action === 'adjustExpiry') {
      const accountId = String(event.accountId || '').trim();
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      if (acc.role === h.ROLES.ADMIN) return { ok: false, error: '管理员账号长期有效，无需调整有效期' };
      const nextExpiresAt = event.expiresAt === '长期有效' || event.expiresAt === null
        ? null
        : (typeof event.expiresAt === 'number' ? event.expiresAt : Date.parse(String(event.expiresAt || '')));
      if (nextExpiresAt !== null && Number.isNaN(nextExpiresAt)) {
        return { ok: false, error: '有效期格式无效' };
      }
      await db.collection('accounts').doc(acc._id).update({ data: { expiresAt: nextExpiresAt, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_adjust_expiry',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { expiresAt: acc.expiresAt || null },
          after: { expiresAt: nextExpiresAt },
          undoable: true
        })
      });
      return { ok: true, data: { accountId, expiresAt: nextExpiresAt } };
    }

    if (action === 'renewAccount') {
      const accountId = String(event.accountId || '').trim();
      const extendDays = Number(event.extendDays || 90);
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      const baseMs = acc.expiresAt && acc.expiresAt > Date.now() ? acc.expiresAt : Date.now();
      const nextExpiresAt = baseMs + extendDays * h.DAY_MS;
      await db.collection('accounts').doc(acc._id).update({
        data: { status: 'active', expiresAt: nextExpiresAt, updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_renew',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { status: acc.status, expiresAt: acc.expiresAt },
          after: { status: 'active', expiresAt: nextExpiresAt },
          undoable: true
        })
      });
      return { ok: true, data: { accountId, status: 'active', expiresAt: nextExpiresAt } };
    }

    if (action === 'softDeleteAccount') {
      const accountId = String(event.accountId || '').trim();
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      if (acc.role === h.ROLES.ADMIN) return { ok: false, error: '管理员账号不可删除' };
      await db.collection('accounts').doc(acc._id).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_delete',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { isDeleted: false },
          after: { isDeleted: true },
          undoable: true
        })
      });
      return { ok: true, data: { accountId, isDeleted: true } };
    }

    if (action === 'restoreDeletedAccount') {
      const accountId = String(event.accountId || '').trim();
      const accRes = await db.collection('accounts').where(h.buildDataModeQuery({ accountId }, dataMode, true)).limit(1).get();
      if (!accRes.data || accRes.data.length === 0) return { ok: false, error: '账号不存在' };
      const acc = accRes.data[0];
      await db.collection('accounts').doc(acc._id).update({ data: { isDeleted: false, deletedAt: null, updatedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'account_restore_deleted',
          targetType: 'account',
          targetId: accountId,
          dataMode,
          before: { isDeleted: true },
          after: { isDeleted: false },
          undoable: true
        })
      });
      return { ok: true, data: { accountId, isDeleted: false } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
