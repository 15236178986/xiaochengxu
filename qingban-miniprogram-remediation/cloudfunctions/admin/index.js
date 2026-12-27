const cloud = require('wx-server-sdk');
const lessonFlow = require("./lessonFlow");
const demoData = require("./demoData");
const { assertOperationalStudent, assertOperationalTeacher, assertOperationalPackage, assertOperationalPackageOwnership, filterOperationalTeachers } = require("./operationalGuard");
const demoMark = require('./demoMark');
const packageAdjust = require('./packageAdjust');
const studentProfile = require('./studentProfile');
const grantSummary = require('./grants');
const operationLogs = require('./operationLogs');
const { createWorkbookBuffer } = require("./exportXlsx");
const { getAllRows } = require('./paginatedRows');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;


async function requireAdmin(openid) {
  const res = await db.collection('users').where({ _openid: openid }).limit(1).get();
  const user = res.data && res.data[0];
  if (!user || user.role !== 'admin' || isDemoRecord(user)) {
    throw new Error('无权限：仅管理员可执行此操作');
  }
  return user;
}

function makeCode(prefix) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-2026-${s}`;
}

function withinRange(isoStr, startDate, endDate) {
  if (!isoStr) return false;
  const ts = new Date(isoStr).getTime();
  if (startDate) {
    const st = new Date(`${startDate}T00:00:00.000Z`).getTime();
    if (ts < st) return false;
  }
  if (endDate) {
    const et = new Date(`${endDate}T23:59:59.999Z`).getTime();
    if (ts > et) return false;
  }
  return true;
}

function isDemoRecord(row) { return demoMark.isDemoRecord(row); }

function resolveDataScope(event = {}) {
  const scope = String(event.dataScope || 'real').trim();
  return scope === 'demo' || scope === 'all' ? scope : 'real';
}

function enrichBookingNames(bookings, users, teachers) {
  const studentsById = new Map((users || [])
    .filter(row => row && row.role === 'student')
    .map(row => [row._id, row]));
  const usersById = new Map((users || []).map(row => [row._id, row]));
  const teachersById = new Map((teachers || []).map(row => [row._id, row]));

  return (bookings || []).map(row => {
    const student = studentsById.get(row.studentId);
    const teacher = teachersById.get(row.teacherId);
    const teacherUser = teacher && usersById.get(teacher.userId);
    return {
      ...row,
      studentName: row.studentName || (student && student.name) || '',
      teacherName: row.teacherName || (teacher && teacher.name) || (teacherUser && teacherUser.name) || ''
    };
  });
}

exports.main = async (event) => {
  const { action } = event || {};
  const openid = cloud.getWXContext().OPENID;
  const now = new Date();
  const nowIso = now.toISOString();

  try {
    const adminUser = await requireAdmin(openid);
    if (action === 'listDemoData') return await demoData.list(db);
    if (action === 'previewDeleteDemoData') return await demoData.previewDelete(db, openid);
    if (action === 'tagKnownDemoRecords') { if (event.confirm !== true) return {ok:false,message:'需要确认后才能标记示例数据'}; return await demoData.tagKnownDemoRecords(db, openid); }
    if (action === 'deleteDemoData') { if (event.confirm !== true) return {ok:false,message:'需要明确确认后才能清理示例数据'}; return await demoData.deleteAll(db, openid); }

    if (action === 'listStudents') {
      const scope = resolveDataScope(event);
      const keyword = String(event.keyword || '').trim().toLowerCase();
      const limit = Math.min(Math.max(Number(event.limit) || 20, 1), 100);
      const offset = Math.max(Number(event.offset) || 0, 0);
      const [usersRes, packagesRes] = await Promise.all([
        getAllRows(db, 'users'), getAllRows(db, 'packages')
      ]);
      const users = (usersRes.data || []).filter(row => row.role === 'student');
      const scoped = demoData.scopedOperationalData({
        users, teachers: [], packages: packagesRes.data || [], bookings: [], codes: [], internals: []
      }, scope);
      const students = scoped.users
        .filter(row => !keyword || String(row.name || '').toLowerCase().includes(keyword) || String(row.phone || '').includes(keyword))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      const pageRows = students.slice(offset, offset + limit);
      return {
        ok: true, dataScope: scope, total: students.length, offset, limit,
        hasMore: offset + pageRows.length < students.length,
        students: pageRows.map(row => studentProfile.summarizeStudent(row, scoped.packages.filter(pkg => pkg.studentId === row._id)))
      };
    }

    if (action === 'createStudent') {
      const scope = resolveDataScope(event);
      const doc = studentProfile.buildNewStudent(event, adminUser._id, nowIso, { isDemo: scope === 'demo' });
      doc.operationHistory = [{
        action: 'admin_create_student', by: adminUser._id, at: nowIso,
        name: doc.name, phone: doc.phone || '', dataScope: scope
      }];
      const dupRes = await db.collection('users').where({ role: 'student', name: doc.name }).limit(20).get();
      const duplicated = (dupRes.data || []).some(row =>
        demoData.isDemoRow('users', row) === doc.isDemo && String(row.phone || '') === String(doc.phone || '')
      );
      if (duplicated) return { ok: false, message: '已存在同名同手机号的学员，请先核对' };
      const added = await db.collection('users').add({ data: doc });
      return {
        ok: true, studentId: added._id, dataScope: scope,
        student: studentProfile.summarizeStudent(Object.assign({ _id: added._id }, doc), []),
        message: `已新建学员 ${doc.name}（未绑定微信，需用邀请码绑定）`
      };
    }

    if (action === 'updateStudent') {
      const scope = resolveDataScope(event);
      const studentId = String(event.studentId || '').trim();
      if (!studentId) return { ok: false, message: '缺少学员ID' };
      const patch = studentProfile.buildStudentPatch(event);
      await db.runTransaction(async tx => {
        const ref = tx.collection('users').doc(studentId);
        const res = await ref.get();
        const student = res.data;
        if (!student || student.role !== 'student') throw new Error('学员不存在');
        if (demoData.isDemoRow('users', student) !== (scope === 'demo')) throw new Error('数据域不匹配：请切换到对应数据域后再操作');
        if (patch.name && patch.name !== student.name) {
          const exists = await tx.collection('users').where({ role: 'student', name: patch.name }).limit(20).get();
          if ((exists.data || []).some(row => row._id !== studentId && demoData.isDemoRow('users', row) === demoData.isDemoRow('users', student))) {
            throw new Error('已存在同名学员，请核对后确认');
          }
        }
        await ref.update({ data: Object.assign({}, patch, {
          operationHistory: [...(student.operationHistory || []).slice(-49), {
            action: 'admin_update_student', by: adminUser._id, at: nowIso,
            changed: Object.keys(patch),
            before: Object.fromEntries(Object.keys(patch).map(key => [key, student[key] === undefined ? '' : student[key]])),
            after: patch
          }],
          updatedAt: nowIso
        }) });
      });
      return { ok: true, message: '学员资料已更新' };
    }

    if (action === 'adjustPackageLessons') {
      const scope = resolveDataScope(event);
      const { delta, reason } = packageAdjust.validateAdjustment(event);
      const packageId = String(event.packageId || '').trim();
      if (!packageId) return { ok: false, message: '缺少课时包ID' };
      const result = await db.runTransaction(async tx => {
        const ref = tx.collection('packages').doc(packageId);
        const res = await ref.get();
        const pkg = res.data;
        if (!pkg) throw new Error('课时包不存在');
        const isDemoPackage = demoData.isDemoRow('packages', pkg);
        if (isDemoPackage !== (scope === 'demo')) throw new Error('数据域不匹配：请切换到对应数据域后再调整');
        const studentRes = await tx.collection('users').doc(pkg.studentId).get();
        const student = studentRes.data;
        if (!student || student.role !== 'student') throw new Error('课时包所属学员不存在');
        if (demoData.isDemoRow('users', student) !== isDemoPackage) throw new Error('课时包与学员的示例/真实归属不一致，已停止调整');
        const teacherRes = await tx.collection('teachers').doc(pkg.teacherId).get();
        const teacher = teacherRes.data;
        if (!teacher || demoData.isDemoRow('teachers', teacher) !== isDemoPackage) throw new Error('课时包所属教师不存在或数据域不一致');
        const ownerRes = teacher.userId ? await tx.collection('users').doc(teacher.userId).get() : { data: null };
        const owner = ownerRes.data;
        if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || demoData.isDemoRow('users', owner) !== isDemoPackage) {
          throw new Error('教师账号与教师档案归属不一致，已停止调整');
        }
        packageAdjust.assertExpectedTotal(pkg, event.expectTotalLessons);
        const { calc, record } = packageAdjust.buildAdjustRecord(pkg, delta, reason, adminUser._id, nowIso);
        await ref.update({ data: {
          totalLessons: calc.totalAfter,
          remainingLessons: calc.remainingAfter,
          operationHistory: [...(pkg.operationHistory || []), record],
          updatedAt: nowIso
        } });
        return Object.assign({ studentName: student.name || '', teacherName: teacher.name || '', subject: pkg.subject || '' }, calc);
      });
      const verb = delta > 0 ? '增加' : '减少';
      return {
        ok: true, dataScope: scope, ...result,
        message: `已${verb} ${Math.abs(delta)} 节：总课时 ${result.totalBefore} → ${result.totalAfter}，剩余 ${result.remainingBefore} → ${result.remainingAfter}`
      };
    }

    if (action === 'getGrantOverview') {
      const scope = resolveDataScope(event);
      const [usersRes, teachersRes, bookingsRes] = await Promise.all([
        getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'bookings')
      ]);
      const scoped = demoData.scopedOperationalData({
        users: usersRes.data || [], teachers: teachersRes.data || [], packages: [],
        bookings: bookingsRes.data || [], codes: [], internals: []
      }, scope);
      const summary = grantSummary.summarizeGrants({
        students: scoped.users,
        teachers: filterOperationalTeachers(scoped.teachers, scoped.users),
        bookings: scoped.bookings
      });
      return {
        ok: true, dataScope: scope, counters: summary.counters,
        teachers: summary.teachers, students: summary.students,
        recent: grantSummary.recentGrantEvents({ students: scoped.users, teachers: scoped.teachers }, 30)
      };
    }

    if (action === 'listOperationLogs') {
      const scope = resolveDataScope(event);
      const [usersRes, teachersRes, packagesRes, bookingsRes, codesRes] = await Promise.all([
        getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages'),
        getAllRows(db, 'bookings'), getAllRows(db, 'invite_codes')
      ]);
      const scoped = demoData.scopedOperationalData({
        users: usersRes.data || [], teachers: teachersRes.data || [], packages: packagesRes.data || [],
        bookings: bookingsRes.data || [], codes: codesRes.data || [], internals: []
      }, scope);
      const result = operationLogs.collectOperationLogs({
        users: scoped.users, teachers: scoped.teachers, packages: scoped.packages,
        bookings: scoped.bookings, invite_codes: scoped.codes
      }, usersRes.data || [], {
        keyword: event.keyword, action: event.actionType, startDate: event.startDate,
        endDate: event.endDate, limit: event.limit, offset: event.offset
      });
      return Object.assign({ ok: true, dataScope: scope }, result);
    }

    if (action === 'listOperationActions') {
      const scope = resolveDataScope(event);
      const [usersRes, teachersRes, packagesRes, bookingsRes, codesRes] = await Promise.all([
        getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages'),
        getAllRows(db, 'bookings'), getAllRows(db, 'invite_codes')
      ]);
      const scoped = demoData.scopedOperationalData({
        users: usersRes.data || [], teachers: teachersRes.data || [], packages: packagesRes.data || [],
        bookings: bookingsRes.data || [], codes: codesRes.data || [], internals: []
      }, scope);
      return {
        ok: true, dataScope: scope,
        actions: operationLogs.availableActions({
          users: scoped.users, teachers: scoped.teachers, packages: scoped.packages,
          bookings: scoped.bookings, invite_codes: scoped.codes
        })
      };
    }

    if (action === 'getDashboard') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [uRes, tRes, tiRes, pRes, bRes, cRes, cfgRes] = await Promise.all([
        getAllRows(db, 'users'),
        getAllRows(db, 'teachers'),
        getAllRows(db, 'teacher_internal'),
        getAllRows(db, 'packages'),
        getAllRows(db, 'bookings'),
        getAllRows(db, 'invite_codes'),
        db.collection('app_config').doc('global_config').get().catch(() => ({ data: {} }))
      ]);

      const allUsers = uRes.data || [];
      const allTeachers = tRes.data || [];
      const allPackages = pRes.data || [];
      const allBookings = bRes.data || [];
      const allCodes = cRes.data || [];
      const dataScope = resolveDataScope(event);
      const operational = demoData.scopedOperationalData({
        users: allUsers,
        teachers: allTeachers,
        packages: allPackages,
        bookings: allBookings,
        codes: allCodes,
        internals: tiRes.data || []
      }, dataScope);
      const students = operational.users.filter((u) => u.role === 'student');
      const teachers = filterOperationalTeachers(operational.teachers, operational.users);
      const internals = operational.internals;
      const realPackages = operational.packages;
      const realBookings = operational.bookings;
      const realCodes = operational.codes;

      let bookings = realBookings;
      let packages = realPackages;
      if (teacherId) {
        bookings = bookings.filter((b) => b.teacherId === teacherId);
        packages = packages.filter((p) => p.teacherId === teacherId);
      }
      if (studentId) {
        bookings = bookings.filter((b) => b.studentId === studentId);
        packages = packages.filter((p) => p.studentId === studentId);
      }
      if (startDate || endDate) {
        bookings = bookings.filter((b) => withinRange(b.scheduledAt || b.createdAt, startDate, endDate));
      }
      if (subject) bookings = bookings.filter(b => b.subject === subject);
      if (lessonTag) bookings = bookings.filter(b => (b.lessonTag || b.type) === lessonTag);
      if (status) bookings = bookings.filter(b => b.status === status);

      const pendingTeachers = teachers.filter((t) => t.auditStatus === 'pending' && !t.isAdmin).length;
      const pendingReview = realBookings.filter(b => b.status === 'pending_review').length;
      const pendingParentConfirm = realBookings.filter(b => b.status === 'pending_parent_confirm' || b.status === 'pending_confirm').length;
      const pendingConfirmOver24 = realBookings.filter((b) => {
        if (b.status !== 'pending_confirm' || !b.submittedAt) return false;
        return (now.getTime() - new Date(b.submittedAt).getTime()) > 24 * 3600 * 1000;
      }).length;
      const pendingClosePackages = realPackages.filter((p) => p.status === 'pending_close').length;

      // Conversion excludes courtesy lessons
      const trialCompleted = bookings.filter((b) => (b.type === 'trial' || b.type === 'comp_trial') && b.status === 'completed').length;
      const convertedStudents = new Set(packages.map((p) => p.studentId)).size;

      return {
        ok: true,
        dataScope,
        todos: {
          pendingTeachers,
          pendingReview,
          pendingParentConfirm,
          pendingConfirmOver24,
          pendingClosePackages
        },
        metrics: {
          totalBookings: bookings.length,
          completedCount: bookings.filter(b => b.status === 'completed').length,
          pendingCount: bookings.filter(b => ['pending_teacher','confirmed','pending_review','revision_required','pending_parent_confirm','pending_confirm'].includes(b.status)).length,
          voidedCount: bookings.filter(b => b.status === 'voided').length,
          voidedFormalCount: bookings.filter(b => b.status === 'voided' && b.type === 'formal').length,
          voidedNonFormalCount: bookings.filter(b => b.status === 'voided' && b.type !== 'formal').length,
          completedFormal: bookings.filter((b) => b.type === 'formal' && b.status === 'completed').length,
          completedTrial: trialCompleted,
          teacherGiftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'teacher_gift').length,
          managementGiftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'management_gift').length,
          trialCount: bookings.filter((b) => ['trial','comp_trial'].includes(b.lessonTag || b.type)).length,
          courtesyCount: bookings.filter((b) => ((b.lessonTag || b.type) === 'courtesy')).length,
          giftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'gift').length,
          otherNonFormalCount: bookings.filter((b) => (b.lessonTag || b.type) === 'other_nonformal').length,
          noShowCount: bookings.filter((b) => b.status === 'no_show').length,
          activePackages: packages.filter((p) => p.status === 'active').length,
          conversionRate: trialCompleted > 0 ? Math.min(100, Math.round((convertedStudents / trialCompleted) * 100)) : 0
        },
        subjects: [...new Set(realBookings.map(b => b.subject).filter(Boolean))].sort(),
        teachers: teachers.filter((t) => !t.isAdmin && Boolean(t.userId)).map((t) => ({
          ...t,
          teacherGiftQuota: Number(t.teacherGiftQuota || 0),
          teacherGiftHistory: Array.isArray(t.teacherGiftHistory) ? t.teacherGiftHistory : [],
          internal: internals.find((i) => i.teacherId === t._id) || null
        })),
        students: students.map((s) => ({
          _id: s._id,
          name: s.name,
          grade: s.grade || '',
          trialUsedCount: Number(s.trialUsedCount || 0),
          trialQuota: Number(s.trialQuota || 0), managementGiftQuota: Number(s.managementGiftQuota || 0),
          status: s.status || 'active'
        })),
        codes: realCodes,
        packages,
        adminInfo: { name: adminUser.name || '管理员', adminNo: adminUser.adminNo || adminUser._id },
        demoSummary: { users: allUsers.filter(isDemoRecord).length, teachers: allTeachers.filter(isDemoRecord).length, packages: allPackages.filter(isDemoRecord).length, bookings: allBookings.filter(isDemoRecord).length, inviteCodes: allCodes.filter(isDemoRecord).length },
        bookings: bookings.slice(0, 100),
        config: {
          ...(cfgRes.data || {}),
        }
      };
    }

    if (action === 'auditTeacher') {
      const { teacherId, auditStatus, internalGrade, internalScore, trialEvalNote } = event;
      await db.runTransaction(async tx => {
        const teacherRef = tx.collection('teachers').doc(teacherId);
        const teacherRes = await teacherRef.get();
        const teacher = teacherRes.data;
        const ownerRes = teacher && teacher.userId
          ? await tx.collection('users').doc(teacher.userId).get()
          : { data: null };
        assertOperationalTeacher(teacher, ownerRes.data);
        await teacherRef.update({
          data: {
            auditStatus,
            operationHistory: [...(teacher.operationHistory || []), {
              action: 'admin_audit_teacher', by: openid, at: nowIso, auditStatus
            }],
            updatedAt: nowIso
          }
        });
        const tiRes = await tx.collection('teacher_internal').where({ teacherId }).limit(1).get();
        if (tiRes.data && tiRes.data[0]) {
          await tx.collection('teacher_internal').doc(tiRes.data[0]._id).update({
            data: {
              internalGrade: internalGrade ?? tiRes.data[0].internalGrade,
              internalScore: Number(internalScore ?? tiRes.data[0].internalScore ?? 0),
              trialEvalNote: trialEvalNote ?? tiRes.data[0].trialEvalNote,
              updatedAt: nowIso
            }
          });
        }
      });
      return { ok: true, message: `已完成审核操作：${auditStatus}` };
    }

        if (action === 'recordViolation') {
      const { teacherId, violationType, memo } = event;
      const result = await db.runTransaction(async tx => {
        const teacherRef = tx.collection('teachers').doc(teacherId);
        const teacherRes = await teacherRef.get();
        const teacher = teacherRes.data;
        const ownerRes = teacher && teacher.userId
          ? await tx.collection('users').doc(teacher.userId).get()
          : { data: null };
        assertOperationalTeacher(teacher, ownerRes.data);
        const tiRes = await tx.collection('teacher_internal').where({ teacherId }).limit(1).get();
        const ti = tiRes.data && tiRes.data[0];
        const existingVios = (ti && ti.violations) || [];
        let penalty = '';
        const patchTeacher = {};
        let internalMemo = (ti && ti.internalMemo) || (ti && ti.settlementMemo) || '';

        if (violationType === 'trial_no_show') {
          const trialCount = existingVios.filter((v) => v.type === 'trial_no_show').length;
          if (trialCount === 0) {
            penalty = '首次试课放鸽子：警告降级并暂停派单7–14天';
            patchTeacher.dispatchPaused = true;
          } else {
            penalty = '二次试课放鸽子：下架拉黑';
            patchTeacher.isBlacklisted = true;
            patchTeacher.dispatchPaused = true;
          }
        } else if (violationType === 'formal_no_show') {
          penalty = '正课放鸽子致使退课：直接下架拉黑并生成内部异常处理备忘';
          patchTeacher.isBlacklisted = true;
          patchTeacher.dispatchPaused = true;
          internalMemo = `[${nowIso.slice(0, 10)}] 正课放鸽子触发下架拉黑，需核查课程与订单记录。${memo || ''}`;
        }

        const newVio = {
          id: `vio_${Date.now()}`,
          type: violationType,
          date: nowIso.slice(0, 10),
          penalty,
          memo: memo || ''
        };
        await teacherRef.update({
          data: {
            ...patchTeacher,
            operationHistory: [...(teacher.operationHistory || []), {
              action: 'admin_record_violation', by: openid, at: nowIso, violation: newVio
            }],
            updatedAt: nowIso
          }
        });
        if (ti) {
          await tx.collection('teacher_internal').doc(ti._id).update({
            data: {
              violations: [...existingVios, newVio],
              internalMemo,
              updatedAt: nowIso
            }
          });
        }
        return { penalty };
      });
      return { ok: true, message: result.penalty };
    }

        if (action === 'generateInviteCode') {
      const { role, presetName, presetGrade, presetTrialQuota, note } = event; const initialTrialQuota = role === 'student' ? Number(presetTrialQuota ?? 1) : 0; if (role === 'student' && (!Number.isInteger(initialTrialQuota) || initialTrialQuota < 1 || initialTrialQuota > 6)) return { ok:false, message:'学员邀请码初始试课次数须为1至6次' };
      const prefix = role === 'teacher' ? 'TCH' : 'STU';
      const code = makeCode(prefix);
      const doc = { isDemo: false, dataOrigin: 'real',
        code,
        role: role === 'teacher' ? 'teacher' : 'student',
        status: 'unused',
        presetName: presetName || '',
        presetGrade: presetGrade || '',
        presetTrialQuota: initialTrialQuota,
        note: note || '',
        usedByOpenid: '',
        usedAt: '',
        createdBy: openid,
        operationHistory: [{ action: 'admin_generate_invite_code', by: openid, at: nowIso, role: role === 'teacher' ? 'teacher' : 'student' }],
        createdAt: nowIso
      };
      await db.collection('invite_codes').add({ data: doc });
      return { ok: true, code, message: `已生成一次性邀请码：${code}` };
    }

    if (action === 'adjustStudentQuota') {
      const studentId = event.studentId;
      const delta = Number(event.trialQuotaDelta ?? 1);
      if (!Number.isInteger(delta) || delta < 1 || delta > 6) return { ok: false, message: '每次增加次数须为1至6的整数' };
      const result = await db.runTransaction(async tx => {
        const ref = tx.collection('users').doc(studentId);
        const res = await ref.get();
        const s = res.data;
        assertOperationalStudent(s);
        const used = Number(s.trialUsedCount || 0);
        const current = Number(s.trialQuota || 0);
        const next = current + delta;
        if (used + next > 6) throw Error('试课总次数最多6次，当前已用' + used + '次，剩余' + current + '次');
        await ref.update({ data: {
          trialQuota: next,
          trialQuotaUpdatedAt: nowIso,
          trialQuotaHistory: [...(s.trialQuotaHistory || []).slice(-49), {
            action: 'admin_adjust_trial_quota',
            delta,
            before: current,
            after: next,
            used,
            by: openid,
            at: nowIso
          }],
          updatedAt: nowIso
        } });
        return { used, remaining: next, total: used + next };
      });
      return { ok: true, ...result, message: '试课次数已增加，当前已用' + result.used + '次，剩余' + result.remaining + '次' };
    }

    if (action === 'adjustTeacherGiftQuota' || action === 'adjustManagementGiftQuota') {
      const teacherMode = action === 'adjustTeacherGiftQuota';
      const id = teacherMode ? event.teacherId : event.studentId;
      const delta = Number(event.delta);
      if (!Number.isInteger(delta) || delta < 1 || delta > 200) return { ok:false, message:'额度增量须为1至200的整数' };
      const requestId = teacherMode ? String(event.requestId || '').trim() : '';
      if (teacherMode && !/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return { ok:false, message:'缺少有效发放请求标识，请重试' };
      const result = await db.runTransaction(async tx => {
        const ref = tx.collection(teacherMode ? 'teachers' : 'users').doc(id);
        const res = await ref.get(), u = res.data;
        if (teacherMode) {
          const ownerRes = u && u.userId ? await tx.collection('users').doc(u.userId).get() : { data: null };
          assertOperationalTeacher(u, ownerRes.data);
        } else {
          assertOperationalStudent(u);
        }
        const field = teacherMode ? 'teacherGiftQuota' : 'managementGiftQuota';
        const historyField = teacherMode ? 'teacherGiftHistory' : 'managementGiftHistory';
        const history = Array.isArray(u[historyField]) ? u[historyField] : [];
        if (teacherMode) {
          const prior = history.find(item => item && item.requestId === requestId);
          if (prior) {
            if (Number(prior.delta) !== delta) throw Error('请求标识已被占用');
            return { before: Number(prior.before), after: Number(prior.after), alreadyApplied: true };
          }
        }
        const before = Number(u[field] || 0), after = before + delta;
        const entry = { action:'grant', delta, before, after, by:openid, at:nowIso, reason:String(event.reason||'管理员发放').slice(0,200) };
        if (teacherMode) entry.requestId = requestId;
        await ref.update({ data:{ [field]:after, [historyField]:[...history.slice(-49), entry], updatedAt:nowIso } });
        return { before, after, alreadyApplied:false };
      });
      return { ok:true, ...result, message:result.alreadyApplied?'该次赠课额度已发放，无需重复操作':'赠课额度已发放' };
    }
    if (action === 'correctCompletedLesson') {
      const result = await lessonFlow.correctCompleted(event.bookingId,event.correctedLessonLog,event.reason,openid,nowIso);
      return {ok:true,...result,message:'原记录已冲正并创建更正记录'};
    }
    if (action === 'resetUserBinding') {
      const { userId } = event;
      if (!userId) return { ok: false, message: '缺少用户ID' };
      await db.runTransaction(async tx => {
        const ref = tx.collection('users').doc(userId);
        const userRes = await ref.get();
        const target = userRes.data;
        if (!target || isDemoRecord(target) || target.role === 'admin') {
          throw Error('目标账号不存在、属于示例数据或不允许重置管理员绑定');
        }
        if (target.role === 'student') {
          assertOperationalStudent(target);
        } else if (target.role === 'teacher') {
          const teacherRes = await tx.collection('teachers').where({ userId }).limit(1).get();
          const teacher = teacherRes.data && teacherRes.data[0];
          assertOperationalTeacher(teacher, target);
        } else {
          throw Error('仅支持重置真实学员或教师账号绑定');
        }
        await ref.update({
          data: {
            _openid: `RESET_${Date.now()}_${userId}`,
            status: 'unbound',
            operationHistory: [...(target.operationHistory || []), {
              action: 'admin_reset_user_binding', by: openid, at: nowIso,
              role: target.role, previousStatus: target.status || ''
            }],
            updatedAt: nowIso
          }
        });
      });
      return { ok: true, message: '已重置该用户微信绑定' };
    }

     if (action === 'assignOrRenewPackage') {
      const { packageId, studentId, teacherId, subject, addLessons, lessons } = event;
      const rawQty = lessons !== undefined && lessons !== null && lessons !== '' ? lessons : addLessons;
      const qty = Number(rawQty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 200) return {ok:false,message:'课时数须为 1 至 200 的正整数'};
      if (packageId) {
        await db.runTransaction(async tx => {
          const ref=tx.collection('packages').doc(packageId),res=await ref.get(),pkg=res.data;
          assertOperationalPackage(pkg);
          if(pkg.status!=='active') throw Error('仅进行中的正课课时包可以续课');
          const studentRes = await tx.collection('users').doc(pkg.studentId).get();
          assertOperationalStudent(studentRes.data);
          const teacherRes = await tx.collection('teachers').doc(pkg.teacherId).get();
          const teacher = teacherRes.data;
          const ownerRes = teacher && teacher.userId ? await tx.collection('users').doc(teacher.userId).get() : { data: null };
          assertOperationalTeacher(teacher, ownerRes.data);
          if (teacher._id !== pkg.teacherId || studentRes.data._id !== pkg.studentId) throw Error('课时包归属不匹配，已停止续课');
          const totalBefore=Number(pkg.totalLessons||0),remainingBefore=Number(pkg.remainingLessons||0);
          const totalAfter=totalBefore+qty,remainingAfter=remainingBefore+qty;
          await ref.update({data:{totalLessons:totalAfter,remainingLessons:remainingAfter,operationHistory:[...(pkg.operationHistory||[]),{action:'admin_renew',by:openid,at:nowIso,delta:qty,totalBefore,totalAfter,remainingBefore,remainingAfter}],updatedAt:nowIso}});
        });
        return {ok:true,message:`已续课 ${qty} 节`};
      }
      await db.runTransaction(async tx => {
        const sRes=await tx.collection('users').doc(studentId).get();
        const tRes=await tx.collection('teachers').doc(teacherId).get();
        assertOperationalStudent(sRes.data);
        const ownerRes=tRes.data&&tRes.data.userId?await tx.collection('users').doc(tRes.data.userId).get():{data:null};
        assertOperationalTeacher(tRes.data, ownerRes.data);
        await tx.collection('packages').add({data:{isDemo:false,dataOrigin:'real',studentId,studentName:sRes.data.name,teacherId,teacherName:tRes.data.name,subject:subject||'数学',totalLessons:qty,usedLessons:0,pendingLessons:0,noShowLessons:0,remainingLessons:qty,status:'active',closeRequestedAt:'',closedAt:'',operationHistory:[{action:'admin_assign',by:openid,at:nowIso,delta:qty,totalBefore:0,totalAfter:qty,remainingBefore:0,remainingAfter:qty,usedBefore:0,usedAfter:0}],createdAt:nowIso,updatedAt:nowIso}});
      });
      return {ok:true,message:`已分配新正课课时包（${qty} 节）`};
    }

    if (action === 'confirmClosePackage') {
      const { packageId } = event;
      await db.runTransaction(async tx => {
        const ref = tx.collection('packages').doc(packageId);
        const res = await ref.get(), pkg = res.data;
        const studentRes = pkg ? await tx.collection('users').doc(pkg.studentId).get() : { data: null };
        const teacherRes = pkg ? await tx.collection('teachers').doc(pkg.teacherId).get() : { data: null };
        const teacher = teacherRes.data;
        const ownerRes = teacher && teacher.userId
          ? await tx.collection('users').doc(teacher.userId).get()
          : { data: null };
        assertOperationalPackageOwnership(pkg, studentRes.data, teacher, ownerRes.data);
        if (pkg.status !== 'pending_close') throw Error('该课时包不在待确认结单状态');
        if (Number(pkg.remainingLessons || 0) !== 0 || Number(pkg.pendingLessons || 0) !== 0) throw Error('课时包仍有剩余课时或待确认课程，不能结单');
        await ref.update({data:{
          status:'closed',
          closedAt:nowIso,
          operationHistory:[...(pkg.operationHistory||[]),{action:'admin_confirm_close',by:openid,at:nowIso}],
          updatedAt:nowIso
        }});
      });
      return {ok:true,message:'已确认结单'};
    }

    if (action === 'listLessonBookings') {
      const [bRes, uRes, tRes, pRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterOperationalData({
        users: uRes.data || [],
        teachers: tRes.data || [],
        packages: pRes.data || [],
        bookings: bRes.data || []
      });
      const bookings = operational.bookings.sort((a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
      );
      return { ok: true, bookings };
    }
    if (action === 'listLessonLogVersions') {
      const res = await getAllRows(db, 'lesson_log_versions', { bookingId: event.bookingId });
      return { ok: true, versions: (res.data || []).sort((a, b) => Number(b.version) - Number(a.version)) };
    }
    if (action === 'reviewLessonLog') {
      const { bookingId, decision, reason } = event;
      const result = await lessonFlow.review(bookingId, decision, reason, (await requireAdmin(openid))._id, nowIso);
      return { ok: true, ...result, message: result.autoReleased ? '审核已超过24小时，系统自动放行，家长有48小时确认' : (decision === 'approve' ? '已放行，家长有48小时确认' : '已驳回，等待教师修改') };
    }
    if (action === 'recallLessonLog') {
      await lessonFlow.recall(event.bookingId, event.reason, (await requireAdmin(openid))._id, nowIso);
      return { ok: true, message: '已追回，重新进入审核流程' };
    }
    if (action === 'voidLessonLog') {
      await lessonFlow.voidLesson(event.bookingId, event.reason, (await requireAdmin(openid))._id, nowIso, event.restoreFormalCredit);
      return { ok: true, message: '回执已作废' };
    }
    if (action === 'forceConfirmBookingLegacyDisabled') {
      return { ok: false, message: '旧版代确认入口已停用' };
      const { bookingId } = event;
      const bRes = await db.collection('bookings').doc(bookingId).get();
      const b = bRes.data;
      if (!b || b.status !== 'pending_confirm') {
        return { ok: false, message: '该订单不在待确认消课状态' };
      }
      await db.collection('bookings').doc(bookingId).update({
        data: { status: 'completed', confirmedAt: nowIso, updatedAt: nowIso }
      });
      if (b.type === 'formal' && b.packageId) {
        await db.collection('packages').doc(b.packageId).update({
          data: { pendingLessons: _.inc(-1), usedLessons: _.inc(1), updatedAt: nowIso }
        });
      }
      return { ok: true, message: '已代确认消课并更新课时包' };
    }

    if (action === 'updateConfig') {
      const { wecomInviteText, wecomQrUrl, wecomQrTip } = event;
      await db.collection('app_config').doc('global_config').update({
        data: {
          wecomInviteText: wecomInviteText || '',
          wecomQrUrl: wecomQrUrl || '',
          wecomQrTip: wecomQrTip || '',
          updatedAt: nowIso
        }
      });
      return { ok: true, message: '企微邀请配置已保存' };
    }

    if (action === 'exportXlsx') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [bookingsRes, usersRes, teachersRes, packagesRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterOperationalData({
        users: usersRes.data || [],
        teachers: teachersRes.data || [],
        packages: packagesRes.data || [],
        bookings: bookingsRes.data || []
      });
      let list = enrichBookingNames(operational.bookings, operational.users, operational.teachers);
      if (teacherId) list = list.filter(row => row.teacherId === teacherId);
      if (studentId) list = list.filter(row => row.studentId === studentId);
      if (startDate || endDate) list = list.filter(row => withinRange(row.scheduledAt || row.createdAt, startDate, endDate));
      if (subject) list = list.filter(row => row.subject === subject);
      if (lessonTag) list = list.filter(row => (row.lessonTag || row.type) === lessonTag);
      if (status) list = list.filter(row => row.status === status);

      const XLSX = require('xlsx');
      const buffer = createWorkbookBuffer(list, XLSX);
      const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
      const fileName = `青伴课堂课程记录_${datePart}.xlsx`;
      const uploaded = await cloud.uploadFile({
        cloudPath: `course-exports/${Date.now()}-${fileName}`,
        fileContent: buffer
      });
      return { ok: true, fileID: uploaded.fileID, fileName, count: list.length };
    }

    if (action === 'exportCsv') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [bRes, uRes, tRes, pRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterOperationalData({
        users: uRes.data || [],
        teachers: tRes.data || [],
        packages: pRes.data || [],
        bookings: bRes.data || []
      });
      let list = enrichBookingNames(operational.bookings, operational.users, operational.teachers);
      if (teacherId) list = list.filter((b) => b.teacherId === teacherId);
      if (studentId) list = list.filter((b) => b.studentId === studentId);
      if (startDate || endDate) list = list.filter((b) => withinRange(b.scheduledAt || b.createdAt, startDate, endDate));
      if (subject) list = list.filter(b => b.subject === subject);
      if (lessonTag) list = list.filter(b => (b.lessonTag || b.type) === lessonTag);
      if (status) list = list.filter(b => b.status === status);

      const header = ['订单ID', '类型', '课程标签', '状态', '学员', '老师', '科目', '上课时间', '时长(h)', '课时包ID', '回放链接'];
      const rows = list.map((b) => [
        b._id,
        b.type,
        b.lessonTag || b.type,
        b.status,
        b.studentName || '',
        b.teacherName || '',
        b.subject || '',
        b.scheduledAt || '',
        b.durationHours || 1,
        b.packageId || '',
        (b.lessonLog && b.lessonLog.replayLink) || ''
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));

      return { ok: true, csv: [header.join(','), ...rows].join(String.fromCharCode(10)), count: list.length };
    }

    return { ok: false, message: '未知 admin 操作' };
  } catch (err) {
    console.error('[admin] error', err);
    return { ok: false, message: err.message || '服务异常' };
  }
};
