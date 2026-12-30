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
    if (action === 'listStudents') {
      h.assertRole(caller, [h.ROLES.TEACHER, h.ROLES.ADMIN]);
      const [stuRes, pkgRes, convRes, bkgRes, cmpRes] = await Promise.all([
        db.collection('students').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('lessonPackages').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('trialConversions').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('bookings').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('complaints').where(h.buildDataModeQuery({}, dataMode)).get()
      ]);
      const allPkgs = (pkgRes.data || []).filter((p) => p.isDeleted !== true);
      const allConvs = convRes.data || [];
      const allBkgs = (bkgRes.data || []).filter((b) => b.isDeleted !== true);
      const allCmps = (cmpRes.data || []).filter((c) => c.isDeleted !== true);
      const trialCap = 6;
      let list = stuRes.data || [];

      if (caller.role === h.ROLES.TEACHER) {
        const linkedIds = new Set();
        allPkgs.filter((p) => p.teacherId === caller.accountId).forEach((p) => linkedIds.add(p.studentId));
        allBkgs.filter((b) => b.teacherId === caller.accountId).forEach((b) => linkedIds.add(b.studentId));
        allConvs.filter((c) => c.teacherId === caller.accountId).forEach((c) => linkedIds.add(c.studentId));
        list = list.filter((s) => linkedIds.has(s.studentId));
      }

      if (event.keyword) {
        const kw = String(event.keyword).trim().toLowerCase();
        list = list.filter((s) => String(s.name || '').toLowerCase().includes(kw));
      }
      if (event.status) {
        list = list.filter((s) => s.status === event.status);
      }

      const enriched = list.map((s) => {
        const pkgs = allPkgs.filter((p) => p.studentId === s.studentId && (caller.role === h.ROLES.TEACHER ? p.teacherId === caller.accountId : true));
        const convMatch = caller.role === h.ROLES.TEACHER
          ? allConvs.find((c) => c.studentId === s.studentId && c.teacherId === caller.accountId)
          : allConvs.find((c) => c.studentId === s.studentId && c.converted === true);
        const stuBkgs = allBkgs.filter((b) => b.studentId === s.studentId);
        const usedTrialCount = stuBkgs.filter((b) => (b.type || b.courseType) === 'trial').length;
        const pendingComplaintCount = allCmps.filter((c) => c.studentId === s.studentId && c.status === 'pending').length;
        const pendingConfirmCount = stuBkgs.filter((b) => b.status === 'receipt_sent').length;
        const regularHoursRemaining = pkgs.reduce((sum, p) => sum + Number(p.remainingLessons || 0), 0);
        const compensationCredits = Number(s.compensationCredits || 0);
        return Object.assign({}, h.sanitizeForClient(s, caller.role), {
          gradeLevel: s.gradeLevel || s.grade || '',
          totalLessons: pkgs.reduce((sum, p) => sum + Number(p.totalLessons || 0), 0),
          packageCount: pkgs.length,
          usedTrialCount,
          trialCap,
          trialQuotaRemaining: Math.max(0, trialCap - usedTrialCount),
          compensationTrialRemaining: compensationCredits,
          regularHoursRemaining,
          pendingComplaintCount,
          pendingConfirmCount,
          converted: convMatch ? Boolean(convMatch.converted) : Boolean(s.converted),
          compensationCredits
        });
      });

      return { ok: true, dataMode, data: enriched };
    }

    if (action === 'getStudentDetail') {
      const studentId = String(event.studentId || '').trim();
      if (caller.role === h.ROLES.STUDENT && caller.accountId !== studentId) {
        return { ok: false, code: 'FORBIDDEN', error: '仅可查看本人信息' };
      }
      const stuRes = await db.collection('students').where(h.buildDataModeQuery({ studentId }, dataMode)).limit(1).get();
      if (!stuRes.data || stuRes.data.length === 0) return { ok: false, error: '未找到学生' };
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ studentId }, dataMode)).get();
      const bkgRes = await db.collection('bookings').where(h.buildDataModeQuery({ studentId }, dataMode)).get();
      const cmpRes = await db.collection('complaints').where(h.buildDataModeQuery({ studentId }, dataMode)).get();
      return {
        ok: true,
        data: {
          student: h.sanitizeForClient(stuRes.data[0], caller.role),
          packages: h.sanitizeListForClient(pkgRes.data || [], caller.role),
          bookings: h.sanitizeListForClient(bkgRes.data || [], caller.role),
          complaints: h.sanitizeListForClient(cmpRes.data || [], caller.role)
        }
      };
    }

    if (action === 'createLessonPackage') {
      h.assertRealAdmin(caller);
      const { studentId, teacherId, subject, initialLessons } = event;
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ studentId, teacherId, subject }, dataMode)).get();
      if (h.hasActivePackage(pkgRes.data || [], studentId, teacherId, subject, dataMode)) {
        return { ok: false, code: 'DUPLICATE_ACTIVE_PACKAGE', error: '同一学生+老师+科目已存在进行中的课程包，请使用追加课时' };
      }
      const lessons = Number(initialLessons || 0);
      const now = Date.now();
      const pkg = {
        packageId: `pkg_${now}_${Math.floor(Math.random() * 10000)}`,
        studentId,
        teacherId,
        subject,
        status: h.PACKAGE_STATUS.ACTIVE,
        initialLessons: lessons,
        totalLessons: lessons,
        remainingLessons: lessons,
        usedLessons: 0,
        giftCredits: 0,
        appendRecords: [],
        changeSnapshots: [],
        frozen: false,
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      await db.collection('lessonPackages').add({ data: pkg });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'package_create',
          targetType: 'lessonPackage',
          targetId: pkg.packageId,
          dataMode,
          after: { studentId, teacherId, subject, initialLessons: lessons },
          undoable: true
        })
      });
      return { ok: true, data: pkg };
    }

    if (action === 'topUpPackage') {
      h.assertRealAdmin(caller);
      const { packageId, deltaLessons, note } = event;
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ packageId }, dataMode)).limit(1).get();
      if (!pkgRes.data || pkgRes.data.length === 0) return { ok: false, error: '未找到课程包' };
      const current = pkgRes.data[0];
      const updated = h.applyPackageTopUp(current, deltaLessons, caller.name, note);
      await db.collection('lessonPackages').doc(current._id).update({
        data: {
          initialLessons: updated.initialLessons,
          totalLessons: updated.totalLessons,
          remainingLessons: updated.remainingLessons,
          appendRecords: updated.appendRecords,
          updatedAt: updated.updatedAt
        }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'package_top_up',
          targetType: 'lessonPackage',
          targetId: packageId,
          dataMode,
          before: { totalLessons: current.totalLessons, remainingLessons: current.remainingLessons },
          after: { totalLessons: updated.totalLessons, remainingLessons: updated.remainingLessons },
          undoable: true
        })
      });
      return { ok: true, data: updated };
    }

    if (action === 'undoAppendRecord') {
      h.assertRealAdmin(caller);
      const { packageId, recordId } = event;
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ packageId }, dataMode)).limit(1).get();
      if (!pkgRes.data || pkgRes.data.length === 0) return { ok: false, error: '未找到课程包' };
      const current = pkgRes.data[0];
      const updated = h.undoAppendRecord(current, recordId);
      await db.collection('lessonPackages').doc(current._id).update({
        data: {
          totalLessons: updated.totalLessons,
          remainingLessons: updated.remainingLessons,
          appendRecords: updated.appendRecords,
          updatedAt: updated.updatedAt
        }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'package_append_undo',
          targetType: 'lessonPackage',
          targetId: packageId,
          dataMode,
          before: { totalLessons: current.totalLessons, remainingLessons: current.remainingLessons },
          after: { totalLessons: updated.totalLessons, remainingLessons: updated.remainingLessons }
        })
      });
      return { ok: true, data: updated };
    }

    if (action === 'modifyRemainingLessons') {
      h.assertRealAdmin(caller);
      const { packageId, newRemaining, note } = event;
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ packageId }, dataMode)).limit(1).get();
      if (!pkgRes.data || pkgRes.data.length === 0) return { ok: false, error: '未找到课程包' };
      const current = pkgRes.data[0];
      const updated = h.modifyRemainingLessons(current, newRemaining, caller.name, note);
      await db.collection('lessonPackages').doc(current._id).update({
        data: {
          initialLessons: updated.initialLessons,
          totalLessons: updated.totalLessons,
          remainingLessons: updated.remainingLessons,
          changeSnapshots: updated.changeSnapshots,
          updatedAt: updated.updatedAt
        }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'package_modify_remaining',
          targetType: 'lessonPackage',
          targetId: packageId,
          dataMode,
          before: { totalLessons: current.totalLessons, remainingLessons: current.remainingLessons },
          after: { totalLessons: updated.totalLessons, remainingLessons: updated.remainingLessons },
          undoable: true
        })
      });
      return { ok: true, data: updated };
    }

    if (action === 'deletePackage') {
      h.assertRealAdmin(caller);
      const packageId = String(event.packageId || '').trim();
      const res = await db.collection('lessonPackages').where(h.buildDataModeQuery({ packageId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到课程包' };
      await db.collection('lessonPackages').doc(res.data[0]._id).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'package_delete',
          targetType: 'lessonPackage',
          targetId: packageId,
          dataMode,
          before: { isDeleted: false },
          after: { isDeleted: true },
          undoable: true
        })
      });
      return { ok: true, data: { packageId, isDeleted: true } };
    }

    if (action === 'softDeleteStudent') {
      h.assertRealAdmin(caller);
      const studentId = String(event.studentId || '').trim();
      const res = await db.collection('students').where(h.buildDataModeQuery({ studentId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到学生' };
      await db.collection('students').doc(res.data[0]._id).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'student_delete',
          targetType: 'student',
          targetId: studentId,
          dataMode,
          before: { isDeleted: false },
          after: { isDeleted: true },
          undoable: true
        })
      });
      return { ok: true, data: { studentId, isDeleted: true } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
