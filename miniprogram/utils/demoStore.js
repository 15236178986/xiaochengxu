'use strict';
const { statusLabel, roleLabel } = require('./labels');

const KEY = 'qb_demo_store_v2';
const DAY = 86400000;
function nowMs() { return Date.now(); }

function seed() {
  const t = nowMs();
  return {
    config: {
      autoConfirmHours: 48,
      cancelThresholdHours: 24,
      courtesyLimitHours: 2,
      trialCap: 6,
      wecomQrUrl: ''
    },
    accounts: [
      { accountId: 'adm_demo_001', name: '演示管理员', role: 'admin', isRealAdmin: true, status: 'active', expiresAt: null, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-ADMIN', createdAt: t - 30 * DAY, isDeleted: false },
      { accountId: 'tch_demo_001', name: '林知夏', role: 'teacher', status: 'active', expiresAt: t + 90 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-101', createdAt: t - 25 * DAY, isDeleted: false },
      { accountId: 'tch_demo_002', name: '陈思远', role: 'teacher', status: 'active', expiresAt: t + 60 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-102', createdAt: t - 18 * DAY, isDeleted: false },
      { accountId: 'tch_demo_003', name: '周明哲', role: 'teacher', status: 'active', expiresAt: t + 30 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-103', createdAt: t - 3 * DAY, isDeleted: false },
      { accountId: 'stu_demo_001', name: '王乐乐', role: 'student', status: 'active', expiresAt: t + 120 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-STU-201', createdAt: t - 20 * DAY, isDeleted: false },
      { accountId: 'stu_demo_002', name: '李安然', role: 'student', status: 'disabled', expiresAt: t + 80 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-STU-202', createdAt: t - 12 * DAY, isDeleted: false }
    ],
    teachers: [
      {
        teacherId: 'tch_demo_001', name: '林知夏',
        education: '清华大学 · 应用数学系 · 研二', school: '清华大学 · 应用数学系',
        experienceSummary: '4 年一对一数学/物理授课经验，累计辅导 38 名学员',
        teachingStyle: '擅长用生活化模型拆解压轴函数与几何辅助线，先懂为什么再练怎么做。',
        availableSlots: '周二/周四 19:00-21:00，周六 09:00-12:00',
        subjects: ['数学', '物理'], grades: '小学 / 初中 / 高中',
        status: 'published', reviewStatus: 'approved',
        listed: true, level: 'A', internalLevel: 'A', giftQuota: 3, giftQuotaHours: 3, pendingReceipts: 1,
        highlights: ['所带初三学员期中数学平均提分 21 分', '擅长一对一错题归因与考前冲刺'],
        cases: [{ studentTag: '八年级函数逆袭', outcome: '8 周从 72 分稳步提升到 96 分' }],
        videos: [{ id: 'vid_1', title: '二次函数压轴拆解（精选）', url: 'https://meeting.tencent.com/demo1' }],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        teacherId: 'tch_demo_002', name: '陈思远',
        education: '北京大学 · 外国语学院 · 大四', school: '北京大学 · 外国语学院',
        experienceSummary: '3 年英语阅读与写作辅导经验，累计辅导 24 名学员',
        teachingStyle: '把阅读长难句与写作框架拆成可复用积木，课堂互动节奏明快。',
        availableSlots: '周三/周五 19:00-21:00，周日 14:00-18:00',
        subjects: ['英语'], grades: '小学 / 初中 / 高中',
        status: 'published', reviewStatus: 'approved',
        listed: true, level: 'B', internalLevel: 'B', giftQuota: 2, giftQuotaHours: 2, pendingReceipts: 0,
        highlights: ['英语专八优秀', '擅长听力精听与写作升格'],
        cases: [{ studentTag: '高二英语写作突破', outcome: '从 13 分提升到 21 分（满分 25）' }],
        videos: [{ id: 'vid_2', title: '长难句三步定位法', url: 'https://meeting.tencent.com/demo2' }],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        teacherId: 'tch_demo_003', name: '周明哲',
        education: '复旦大学 · 物理学系 · 大三', school: '复旦大学 · 物理学系',
        experienceSummary: '1 年初中/高中物理辅导经验，试讲思路清晰',
        teachingStyle: '实验直觉配合严谨受力分析，帮助学生打通力学与电磁学模型。',
        availableSlots: '周一/周六 14:00-17:00',
        subjects: ['物理', '化学'], grades: '初中 / 高中',
        status: 'pending_review', reviewStatus: 'pending',
        listed: false, level: 'C', internalLevel: 'C', giftQuota: 1, giftQuotaHours: 1, pendingReceipts: 0,
        highlights: ['全国物理竞赛省一'],
        cases: [],
        videos: [],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    students: [
      {
        studentId: 'stu_demo_001', name: '王乐乐', grade: '八年级', subjects: ['数学', '英语'],
        status: 'active', converted: true, trialCount: 2, compensationCredits: 1,
        targetGoal: '期末数学冲刺 95+', parentNote: '周六上午时间最稳定',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        studentId: 'stu_demo_002', name: '李安然', grade: '七年级', subjects: ['数学'],
        status: 'active', converted: false, trialCount: 1, compensationCredits: 0,
        targetGoal: '夯实几何证明基础', parentNote: '希望先体验 1-2 次试课',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    packages: [
      {
        packageId: 'pkg_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学',
        initialLessons: 12, initialNote: '首次建包录入：八年级秋季数学正课包', createdBy: '教务老师',
        createdAt: t - 25 * DAY,
        totalLessons: 16, remainingLessons: 10, usedLessons: 6, giftCredits: 2,
        frozen: false, status: 'active', dataMode: 'demo', classificationPool: 'demo', isDeleted: false,
        appendRecords: [
          { recordId: 'app_demo_1', type: 'topUp', deltaLessons: 4, note: '期中续费追加', operatorName: '演示管理员', createdAt: t - 5 * DAY, undone: false }
        ]
      },
      {
        packageId: 'pkg_demo_002', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_002', teacherName: '陈思远', subject: '英语',
        initialLessons: 8, initialNote: '首次建包录入：八年级英语写作突破包', createdBy: '教务老师',
        createdAt: t - 18 * DAY,
        totalLessons: 8, remainingLessons: 5, usedLessons: 3, giftCredits: 1,
        frozen: false, status: 'active', dataMode: 'demo', classificationPool: 'demo', isDeleted: false,
        appendRecords: []
      }
    ],
    bookings: [
      {
        bookingId: 'bkg_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学', type: 'regular', courseType: 'regular',
        status: 'receipt_sent', preferredTime: '2026-12-28 19:00-20:00',
        replayUrl: 'https://meeting.tencent.com/replay-demo-1', replayExtractCode: 'QB26',
        confirmedSentAt: t - 1 * DAY, replayExpiresAt: t + 6 * DAY,
        classInfo: '八年级数学 · 一次函数综合压轴', classDate: '2026-12-28', durationMinutes: 60,
        studentPerformance: '课堂专注度高，能独立完成基础建模',
        classFeedback: '完成一次函数综合压轴第 1-3 题讲解',
        homework: '完成错题本第 12-15 题并拍照上传', dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        bookingId: 'bkg_demo_002', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_002', teacherName: '陈思远', subject: '英语', type: 'regular', courseType: 'regular',
        status: 'confirmed', preferredTime: '2026-12-31 10:00-11:00',
        replayUrl: '', replayExtractCode: '', classFeedback: '', homework: '',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        bookingId: 'bkg_demo_003', studentId: 'stu_demo_002', studentName: '李安然',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学', type: 'trial', courseType: 'trial',
        status: 'pending_teacher', preferredTime: '2027-01-02 14:00-15:00',
        replayUrl: '', replayExtractCode: '', classFeedback: '', homework: '',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    complaints: [
      {
        complaintId: 'cmp_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', bookingId: 'bkg_demo_001',
        issueDescription: '回放链接提示需要提取码，希望核对一下。', status: 'pending',
        createdAt: t - 6 * 3600000, dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    compensationRequests: [
      {
        requestId: 'creq_demo_001', teacherId: 'tch_demo_001', teacherName: '林知夏',
        studentId: 'stu_demo_001', studentName: '王乐乐', hours: 1,
        reason: '学生设备断网 20 分钟，申请补课 1 课时', status: 'pending',
        createdAt: t - 12 * 3600000, dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    poolRecords: [
      { recordId: 'pr_real_001', module: '课程订单', title: '张子涵 · 数学正课包 20 节', summary: '线上正式签约订单', classificationPool: 'real', dataMode: 'real', updatedAt: t - 2 * DAY },
      { recordId: 'pr_real_002', module: '老师资料', title: '赵雨桐 · 化学在岗老师', summary: '已通过审核并上架', classificationPool: 'real', dataMode: 'real', updatedAt: t - 3 * DAY },
      { recordId: 'pr_demo_001', module: '课程订单', title: '王乐乐 · 数学正课包 16 节', summary: '演示环境测试订单', classificationPool: 'demo', dataMode: 'demo', updatedAt: t - 1 * DAY },
      { recordId: 'pr_demo_002', module: '课程记录', title: '李安然 · 数学试课预约', summary: '演示环境试课记录', classificationPool: 'demo', dataMode: 'demo', updatedAt: t - 18 * 3600000 },
      { recordId: 'pr_unc_001', module: '课程记录', title: '未归属记录 · 数学体验课', summary: '导入时缺少归属标识，需人工核对', classificationPool: 'unclassified', dataMode: 'unclassified', updatedAt: t - 2 * DAY },
      { recordId: 'pr_unc_002', module: '账号资料', title: '异常记录 · 重复手机号试算', summary: '请确认归属至真实或演示', classificationPool: 'unclassified', dataMode: 'unclassified', updatedAt: t - 36 * 3600000 },
      { recordId: 'pr_arc_001', module: '课程订单', title: '历史完结包 · 七年级英语秋季包', summary: '已全部消耗并归档', classificationPool: 'archived', dataMode: 'demo', updatedAt: t - 10 * DAY }
    ],
    logs: [
      {
        logId: 'log_demo_001', actorName: '演示管理员', action: '追加课时',
        module: '课程包', targetType: 'lessonPackage', targetId: 'pkg_demo_001',
        summary: '为王乐乐数学课程包追加 4 课时',
        changeDiff: [{ field: '总课时', before: '12', after: '16' }, { field: '剩余课时', before: '6', after: '10' }],
        undoPayload: { type: 'topUpPackage', packageId: 'pkg_demo_001', recordId: 'app_demo_1', deltaLessons: 4 },
        createdAt: t - 5 * DAY, dataMode: 'demo', undoable: true, undone: false
      },
      {
        logId: 'log_demo_002', actorName: '演示管理员', action: '审核老师通过',
        module: '老师管理', targetType: 'teacher', targetId: 'tch_demo_001',
        summary: '通过林知夏老师入驻审核并设为 A 级',
        changeDiff: [{ field: '状态', before: '待审核', after: '在岗中' }, { field: '等级', before: '未定级', after: 'A' }],
        createdAt: t - 14 * DAY, dataMode: 'demo', undoable: false, undone: false
      }
    ]
  };
}

function load() {
  try {
    const raw = wx.getStorageSync(KEY);
    if (raw && raw.accounts && raw.poolRecords) return raw;
  } catch (e) {}
  const s = seed();
  save(s);
  return s;
}

function save(s) {
  try { wx.setStorageSync(KEY, s); } catch (e) {}
}

function pushLog(s, action, module, targetType, targetId, summary, changeDiff, undoable, undoPayload) {
  s.logs.unshift({
    logId: 'log_' + nowMs() + '_' + Math.floor(Math.random() * 1000),
    actorName: '演示管理员', action, module, targetType, targetId, summary,
    changeDiff: changeDiff || [],
    undoPayload: undoPayload || null,
    createdAt: nowMs(), dataMode: 'demo', undoable: !!undoable, undone: false
  });
}

function enrichTeacher(t, bookings) {
  const pending = (bookings || []).filter(b => !b.isDeleted && b.teacherId === t.teacherId && b.status === 'confirmed').length;
  return Object.assign({}, t, {
    level: t.level || t.internalLevel || 'B',
    giftQuota: t.giftQuota !== undefined ? t.giftQuota : (t.giftQuotaHours || 0),
    pendingReceipts: pending
  });
}

function handle(name, event = {}) {
  const s = load();
  const act = event.action;

  if (name === 'authService') {
    if (act === 'getSession') {
      return { ok: true, version: '1.0.0', dataMode: 'demo', isRealAdmin: true, role: 'admin', name: '演示管理员', userId: 'adm_demo_001', accountId: 'adm_demo_001', teacherId: 'tch_demo_001', studentId: 'stu_demo_001', status: 'active', expiresAt: null, loginAllowed: true };
    }
    if (act === 'switchView') return { ok: true, activeViewRole: event.viewRole || 'admin' };
    if (act === 'issueInviteCode' || act === 'voidAndReissueInviteCode') {
      const code = 'QB-' + (event.targetRole === 'teacher' ? 'TCH' : 'STU') + '-' + nowMs().toString(36).toUpperCase().slice(-5);
      const targetAcc = event.targetAccountId ? s.accounts.find(a => a.accountId === event.targetAccountId) : null;
      if (targetAcc) { targetAcc.inviteCode = code; save(s); }
      return { ok: true, data: { code, targetRole: event.targetRole || 'student', status: 'active', expiresAt: nowMs() + 7 * DAY } };
    }
    if (act === 'redeemInviteCode') {
      const code = String(event.code || '').trim().toUpperCase();
      if (!code) return { ok: false, error: '请输入邀请码' };
      const acc = s.accounts.find(a => String(a.inviteCode || '').toUpperCase() === code && !a.isDeleted);
      if (!acc) return { ok: false, error: '邀请码不存在或已失效' };
      if (acc.status !== 'active') return { ok: false, error: '账号已停用' };
      return { ok: true, data: { targetRole: acc.role, accountId: acc.accountId, name: acc.name, code } };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'dataService') {
    if (act === 'getBadges') {
      return { ok: true, data: getBadges() };
    }
    if (act === 'getConfig') {
      const cfg = s.config || { autoConfirmHours: 48, cancelThresholdHours: 24, courtesyLimitHours: 2, trialCap: 6, wecomQrUrl: '' };
      return { ok: true, data: Object.assign({}, cfg) };
    }
    if (act === 'updateConfig') {
      const cfg = event.config && typeof event.config === 'object' ? event.config : event;
      const wecomQrUrl = String(cfg.wecomQrUrl || '').trim();
      if (wecomQrUrl && !wecomQrUrl.startsWith('https://')) {
        return { ok: false, error: '企微二维码链接需以 https:// 开头' };
      }
      const before = Object.assign({}, s.config || {});
      s.config = {
        autoConfirmHours: Math.max(1, Number(cfg.autoConfirmHours !== undefined ? cfg.autoConfirmHours : (before.autoConfirmHours || 48))),
        cancelThresholdHours: Math.max(0, Number(cfg.cancelThresholdHours !== undefined ? cfg.cancelThresholdHours : (before.cancelThresholdHours || 24))),
        courtesyLimitHours: Math.max(0, Number(cfg.courtesyLimitHours !== undefined ? cfg.courtesyLimitHours : (before.courtesyLimitHours || 2))),
        trialCap: Math.max(1, Number(cfg.trialCap !== undefined ? cfg.trialCap : (before.trialCap || 6))),
        wecomQrUrl
      };
      pushLog(s, '更新系统配置', '系统配置', 'systemConfig', 'global', '调整试课上限为 ' + s.config.trialCap + ' 次，自动确认 ' + s.config.autoConfirmHours + ' 小时', [], false);
      save(s);
      return { ok: true, data: s.config };
    }
    if (act === 'getOverview') {
      return {
        ok: true, dataMode: 'demo',
        activeTeachers: s.teachers.filter(t => !t.isDeleted && t.status === 'published').length,
        pendingReviewTeachers: s.teachers.filter(t => !t.isDeleted && t.status === 'pending_review').length,
        pendingComplaints: s.complaints.filter(c => !c.isDeleted && c.status === 'pending').length,
        pendingCompensations: s.compensationRequests.filter(c => !c.isDeleted && c.status === 'pending').length,
        unclassifiedCount: s.poolRecords.filter(u => u.classificationPool === 'unclassified').length,
        operationLogCount: s.logs.length
      };
    }
    if (act === 'listPoolRecords') {
      const pool = event.pool || 'all';
      const list = pool === 'all' ? s.poolRecords : s.poolRecords.filter(r => r.classificationPool === pool);
      return {
        ok: true, data: list,
        counts: {
          real: s.poolRecords.filter(r => r.classificationPool === 'real').length,
          demo: s.poolRecords.filter(r => r.classificationPool === 'demo').length,
          unclassified: s.poolRecords.filter(r => r.classificationPool === 'unclassified').length,
          archived: s.poolRecords.filter(r => r.classificationPool === 'archived').length
        }
      };
    }
    if (act === 'listCompensationRequests') {
      const list = event.status ? s.compensationRequests.filter(x => x.status === event.status) : s.compensationRequests;
      return { ok: true, data: list };
    }
    if (act === 'approveCompensationRequest') {
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (!r) return { ok: false, error: '未找到补课申请' };
      if (r.status !== 'pending') return { ok: false, error: '该补课申请已处理' };
      const hours = Number(r.hours || 0);
      r.status = 'approved';
      const stu = s.students.find(x => x.studentId === r.studentId);
      let nextCredits = hours;
      if (stu) {
        stu.compensationCredits = Number(stu.compensationCredits || 0) + hours;
        nextCredits = stu.compensationCredits;
      }
      // Sync visible giftCredits on student's active package
      const activePkgs = s.packages.filter(p => !p.isDeleted && !p.frozen && p.studentId === r.studentId);
      const targetPkg = activePkgs.find(p => p.teacherId === r.teacherId) || activePkgs[0];
      let updatedPackageId = '';
      let nextGiftCredits = null;
      if (targetPkg) {
        targetPkg.giftCredits = Number(targetPkg.giftCredits || 0) + hours;
        updatedPackageId = targetPkg.packageId;
        nextGiftCredits = targetPkg.giftCredits;
      }
      pushLog(
        s, '通过补偿申请', '补偿审批', 'compensation', r.requestId,
        '批准 ' + r.studentName + ' +' + hours + ' 节',
        [{ field: '状态', before: '待审批', after: '已通过' }, { field: '赠课余额', before: String(nextGiftCredits !== null ? nextGiftCredits - hours : 0), after: String(nextGiftCredits !== null ? nextGiftCredits : hours) }],
        true,
        { type: 'approveCompensation', requestId: r.requestId, studentId: r.studentId, packageId: updatedPackageId, hours }
      );
      save(s);
      return { ok: true, data: Object.assign({}, r, { compensationCredits: nextCredits, updatedPackageId, giftCredits: nextGiftCredits }) };
    }
    if (act === 'rejectCompensationRequest') {
      const reason = String(event.reason || '').trim();
      if (!reason) return { ok: false, error: '驳回时请填写原因' };
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (!r) return { ok: false, error: '未找到补课申请' };
      r.status = 'rejected'; r.rejectReason = reason;
      pushLog(s, '驳回补偿申请', '补偿审批', 'compensation', r.requestId, '驳回 ' + r.studentName + '：' + reason, [{ field: '状态', before: '待审批', after: '已驳回' }], false);
      save(s); return { ok: true, data: r };
    }
    if (act === 'listOperationLogs') {
      const mod = String(event.moduleFilter || '').trim();
      const filtered = (!mod || mod === 'all') ? s.logs : s.logs.filter(l => l.module === mod);
      return { ok: true, data: filtered };
    }
    if (act === 'scanUnclassified') return { ok: true, data: s.poolRecords.filter(u => u.classificationPool === 'unclassified') };
    if (act === 'migrateRecordPool') {
      const recId = event.recordId || event.docId;
      const r = s.poolRecords.find(x => x.recordId === recId);
      if (!r) return { ok: false, error: '未找到目标记录' };
      const beforePool = r.classificationPool;
      const beforeDataMode = r.dataMode;
      const target = event.targetPool || event.toPool || 'demo';
      r.classificationPool = target;
      if (target === 'real' || target === 'demo') r.dataMode = target;
      r.updatedAt = nowMs();
      pushLog(
        s, '迁移分类', '数据管理', 'record', r.recordId, r.title,
        [{ field: '归属', before: beforePool, after: target }],
        true,
        { type: 'poolMigrate', recordId: r.recordId, beforePool, beforeDataMode }
      );
      save(s);
      return { ok: true, data: r };
    }
    if (act === 'deletePoolRecord') {
      const recId = event.recordId || event.docId;
      const idx = s.poolRecords.findIndex(x => x.recordId === recId);
      if (idx < 0) return { ok: false, error: '未找到目标记录' };
      const removed = s.poolRecords.splice(idx, 1)[0];
      pushLog(
        s, '删除记录', '数据管理', 'record', removed.recordId, '删除：' + removed.title,
        [{ field: '状态', before: removed.classificationPool, after: '已删除' }],
        true,
        { type: 'poolDelete', record: removed, index: idx }
      );
      save(s);
      return { ok: true };
    }
    if (act === 'undoOperation') {
      const l = s.logs.find(x => x.logId === event.logId);
      if (!l) return { ok: false, error: '未找到操作记录' };
      if (!l.undoable || l.undone) return { ok: false, error: '该操作不可撤销或已撤销' };
      const p = l.undoPayload;
      if (p) {
        if (p.type === 'poolMigrate') {
          const rec = s.poolRecords.find(x => x.recordId === p.recordId);
          if (rec) {
            rec.classificationPool = p.beforePool;
            rec.dataMode = p.beforeDataMode;
            rec.updatedAt = nowMs();
          }
        } else if (p.type === 'poolDelete' && p.record) {
          s.poolRecords.splice(Math.min(p.index || 0, s.poolRecords.length), 0, p.record);
        } else if (p.type === 'disableAccount') {
          const acc = s.accounts.find(x => x.accountId === p.accountId);
          if (acc) acc.status = p.beforeStatus || 'active';
        } else if (p.type === 'topUpPackage') {
          const pkg = s.packages.find(x => x.packageId === p.packageId);
          if (pkg) {
            const ar = pkg.appendRecords.find(x => x.recordId === p.recordId);
            if (ar && !ar.undone) {
              ar.undone = true;
              pkg.totalLessons = Math.max(0, Number(pkg.totalLessons || 0) - Number(p.deltaLessons || 0));
              pkg.remainingLessons = Math.max(0, Number(pkg.remainingLessons || 0) - Number(p.deltaLessons || 0));
            }
          }
        } else if (p.type === 'approveCompensation') {
          const req = s.compensationRequests.find(x => x.requestId === p.requestId);
          if (req) req.status = 'pending';
          const stu = s.students.find(x => x.studentId === p.studentId);
          if (stu) stu.compensationCredits = Math.max(0, Number(stu.compensationCredits || 0) - Number(p.hours || 0));
          if (p.packageId) {
            const pkg = s.packages.find(x => x.packageId === p.packageId);
            if (pkg) pkg.giftCredits = Math.max(0, Number(pkg.giftCredits || 0) - Number(p.hours || 0));
          }
        } else if (p.type === 'updateTeacherLevel') {
          const tch = s.teachers.find(x => x.teacherId === p.teacherId);
          if (tch) { tch.level = p.beforeLevel; tch.internalLevel = p.beforeLevel; }
        } else if (p.type === 'handleComplaint') {
          const cmp = s.complaints.find(x => x.complaintId === p.complaintId);
          if (cmp) cmp.status = p.beforeStatus || 'pending';
        }
      }
      l.undone = true;
      l.undoable = false;
      save(s);
      return { ok: true, data: { logId: l.logId, undone: true } };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'accountService') {
    if (act === 'listAccounts') return { ok: true, data: s.accounts.filter(a => !a.isDeleted) };
    if (act === 'getAccountDetail') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (!a) return { ok: false, error: '账号不存在' };
      const pkgs = s.packages.filter(p => !p.isDeleted && (a.role === 'teacher' ? p.teacherId === a.accountId : p.studentId === a.accountId));
      const bkgs = s.bookings.filter(b => !b.isDeleted && (a.role === 'teacher' ? b.teacherId === a.accountId : b.studentId === a.accountId));
      return { ok: true, data: { account: Object.assign({}, a, { roleLabel: roleLabel(a.role), statusLabel: statusLabel(a.status) }), packages: pkgs, bookings: bkgs } };
    }
    if (act === 'adjustExpiry' || act === 'renewAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (!a) return { ok: false, error: '账号不存在' };
      const before = a.expiresAt || '长期';
      a.expiresAt = event.expiresAt === null ? null : (event.expiresAt || ((a.expiresAt || nowMs()) + Number(event.days || 30) * DAY));
      pushLog(s, '调整有效期', '账号管理', 'account', a.accountId, a.name, [{ field: '有效期', before: String(before), after: a.expiresAt === null ? '长期有效' : String(a.expiresAt) }], false);
      save(s); return { ok: true, data: a };
    }
    if (act === 'disableAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) {
        const beforeStatus = a.status;
        a.status = 'disabled';
        pushLog(s, '停用账号', '账号管理', 'account', a.accountId, a.name, [{ field: '状态', before: '正常', after: '已停用' }], true, { type: 'disableAccount', accountId: a.accountId, beforeStatus });
        save(s);
      }
      return { ok: true };
    }
    if (act === 'restoreAccount' || act === 'restoreDeletedAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) { a.status = 'active'; a.isDeleted = false; save(s); }
      return { ok: true };
    }
    if (act === 'softDeleteAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) { a.isDeleted = true; save(s); }
      return { ok: true };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'teacherService') {
    if (act === 'listTeachers') {
      let list = s.teachers.filter(t => !t.isDeleted);
      if (event.tab === 'review') list = list.filter(t => t.status === 'pending_review');
      else if (event.tab === 'normal') list = list.filter(t => t.status === 'published');
      if (event.keyword) {
        const kw = String(event.keyword).trim().toLowerCase();
        list = list.filter(t => String(t.name || '').toLowerCase().includes(kw) || String(t.school || '').toLowerCase().includes(kw));
      }
      return { ok: true, data: list.map(t => enrichTeacher(t, s.bookings)) };
    }
    if (act === 'getTeacherDetail') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId) || s.teachers[0];
      if (!t) return { ok: false, error: '未找到老师' };
      const bkgs = s.bookings.filter(b => !b.isDeleted && b.teacherId === t.teacherId).map(b => Object.assign({}, b, { teacherName: b.teacherName || t.name, type: b.type || b.courseType || 'regular', courseType: b.courseType || b.type || 'regular', statusLabel: statusLabel(b.status) }));
      const rcps = bkgs.filter(b => b.status === 'receipt_sent' || b.status === 'completed' || b.status === 'disputed').map(b => Object.assign({}, b, { receiptId: 'rcp_' + b.bookingId }));
      return { ok: true, data: { teacher: enrichTeacher(t, s.bookings), bookings: bkgs, receipts: rcps } };
    }
    if (act === 'updateTeacherLevel') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (!t) return { ok: false, error: '未找到老师' };
      const beforeLevel = t.level || t.internalLevel || 'B';
      t.level = event.level;
      t.internalLevel = event.level;
      pushLog(s, '调整等级', '老师管理', 'teacher', t.teacherId, t.name, [{ field: '等级', before: beforeLevel, after: event.level }], true, { type: 'updateTeacherLevel', teacherId: t.teacherId, beforeLevel });
      save(s);
      return { ok: true, data: t };
    }
    if (act === 'setGiftQuota') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (!t) return { ok: false, error: '未找到老师' };
      const raw = event.giftQuotaHours !== undefined ? event.giftQuotaHours : event.giftQuota;
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) return { ok: false, error: '赠课额度须为非负数字' };
      t.giftQuota = val;
      t.giftQuotaHours = val;
      save(s);
      return { ok: true, data: t };
    }
    if (act === 'updateTeacherStatus') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (!t) return { ok: false, error: '未找到老师' };
      if (event.status) { t.status = event.status; t.reviewStatus = event.status === 'published' ? 'approved' : 'pending'; }
      if (event.listed !== undefined) t.listed = !!event.listed;
      save(s);
      return { ok: true, data: t };
    }
    if (act === 'updateTeacherProfile') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId) || s.teachers[0];
      if (!t) return { ok: false, error: '未找到老师' };
      Object.assign(t, event.profile || {});
      save(s);
      return { ok: true, data: t };
    }
    if (act === 'toggleConversionStatus') {
      const stu = s.students.find(x => x.studentId === event.studentId);
      if (!stu) return { ok: false, error: '未找到学生' };
      stu.converted = !!event.converted;
      save(s);
      return { ok: true, data: stu };
    }
    if (act === 'submitCompensationRequest') {
      const tch = s.teachers.find(x => x.teacherId === (event.teacherId || 'tch_demo_001'));
      const stu = s.students.find(x => x.studentId === (event.studentId || 'stu_demo_001'));
      const r = {
        requestId: 'creq_' + nowMs(),
        teacherId: event.teacherId || 'tch_demo_001',
        teacherName: (tch && tch.name) || '任课老师',
        studentId: event.studentId || 'stu_demo_001',
        studentName: event.studentName || (stu && stu.name) || '学员',
        bookingId: event.bookingId || '',
        hours: Number(event.hours || 1),
        reason: event.reason || '课堂网络波动申请补课',
        status: 'pending',
        createdAt: nowMs(), dataMode: 'demo', isDeleted: false
      };
      s.compensationRequests.unshift(r);
      save(s); return { ok: true, data: r };
    }
    if (act === 'listMyCompensationRequests') return { ok: true, data: s.compensationRequests.filter(x => !x.isDeleted) };
    if (act === 'withdrawCompensationRequest') {
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (r) { r.status = 'withdrawn'; save(s); }
      return { ok: true };
    }
    if (act === 'softDeleteTeacher') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) { t.isDeleted = true; save(s); }
      return { ok: true };
    }
    if (act === 'restoreTeacher') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) { t.isDeleted = false; save(s); }
      return { ok: true };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'studentService') {
    if (act === 'listStudents') {
      const trialCap = (s.config && Number(s.config.trialCap)) || 6;
      return {
        ok: true,
        data: s.students.filter(x => !x.isDeleted).map(st => {
          const pkgs = s.packages.filter(p => !p.isDeleted && p.studentId === st.studentId);
          const stuBkgs = s.bookings.filter(b => !b.isDeleted && b.studentId === st.studentId);
          const usedTrialCount = stuBkgs.filter(b => (b.type || b.courseType) === 'trial').length;
          const regularHoursRemaining = pkgs.reduce((sum, p) => sum + Number(p.remainingLessons || 0), 0);
          const compensationCredits = Number(st.compensationCredits || 0);
          return Object.assign({}, st, {
            gradeLevel: st.gradeLevel || st.grade || '',
            totalLessons: pkgs.reduce((sum, p) => sum + Number(p.totalLessons || 0), 0),
            packageCount: pkgs.length,
            usedTrialCount,
            trialCap,
            trialQuotaRemaining: Math.max(0, trialCap - usedTrialCount),
            compensationTrialRemaining: compensationCredits,
            regularHoursRemaining,
            pendingComplaintCount: s.complaints.filter(c => !c.isDeleted && c.studentId === st.studentId && c.status === 'pending').length,
            pendingConfirmCount: stuBkgs.filter(b => b.status === 'receipt_sent').length,
            compensationCredits
          });
        })
      };
    }
    if (act === 'getStudentDetail') {
      const trialCap = (s.config && Number(s.config.trialCap)) || 6;
      const stu = s.students.find(x => x.studentId === event.studentId) || s.students[0];
      if (!stu) return { ok: false, error: '未找到学生' };
      const pkgs = s.packages.filter(p => !p.isDeleted && p.studentId === stu.studentId).map(p => Object.assign({}, p, {
        usedLessons: p.usedLessons !== undefined ? p.usedLessons : Math.max(0, Number(p.totalLessons || 0) - Number(p.remainingLessons || 0))
      }));
      const bkgs = s.bookings.filter(b => !b.isDeleted && b.studentId === stu.studentId).map(b => { const tt = s.teachers.find(x => x.teacherId === b.teacherId) || {}; return Object.assign({}, b, { teacherName: b.teacherName || tt.name || '任课老师', statusLabel: statusLabel(b.status) }); });
      const cmps = s.complaints.filter(c => !c.isDeleted && c.studentId === stu.studentId).map(c => { const b = s.bookings.find(x => x.bookingId === c.bookingId) || {}; const tt = s.teachers.find(x => x.teacherId === c.teacherId) || {}; return Object.assign({}, c, { teacherName: c.teacherName || tt.name || '任课老师', subject: c.subject || b.subject || '课堂回执', statusLabel: statusLabel(c.status) }); });
      const usedTrialCount = bkgs.filter(b => (b.type || b.courseType) === 'trial').length;
      const regularHoursRemaining = pkgs.reduce((sum, p) => sum + Number(p.remainingLessons || 0), 0);
      const enrichedStu = Object.assign({}, stu, {
        gradeLevel: stu.gradeLevel || stu.grade || '',
        usedTrialCount,
        trialCap,
        trialQuotaRemaining: Math.max(0, trialCap - usedTrialCount),
        compensationTrialRemaining: Number(stu.compensationCredits || 0),
        regularHoursRemaining
      });
      return { ok: true, data: { student: enrichedStu, packages: pkgs, bookings: bkgs, complaints: cmps } };
    }
    if (act === 'topUpPackage') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      if (!p) return { ok: false, error: '课程包不存在' };
      const d = Number(event.deltaLessons || event.delta || event.hours || 0);
      if (!(d > 0)) return { ok: false, error: '请输入大于 0 的课时数' };
      const before = p.totalLessons;
      const recId = 'app_' + nowMs();
      p.totalLessons += d; p.remainingLessons += d;
      p.appendRecords.unshift({ recordId: recId, type: 'topUp', deltaLessons: d, note: event.note || '追加课时', operatorName: '演示管理员', createdAt: nowMs(), undone: false });
      pushLog(
        s, '追加课时', '课程包', 'lessonPackage', p.packageId,
        p.studentName + ' · ' + p.subject + ' +' + d + ' 节',
        [{ field: '总课时', before: String(before), after: String(p.totalLessons) }],
        true,
        { type: 'topUpPackage', packageId: p.packageId, recordId: recId, deltaLessons: d }
      );
      save(s); return { ok: true, data: p };
    }
    if (act === 'undoAppendRecord') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      const r = p && p.appendRecords.find(x => x.recordId === event.recordId);
      if (r && !r.undone) { r.undone = true; p.totalLessons -= r.deltaLessons; p.remainingLessons -= r.deltaLessons; save(s); }
      return { ok: true, data: p };
    }
    if (act === 'createLessonPackage') {
      const dup = s.packages.find(p => !p.isDeleted && !p.frozen && p.studentId === event.studentId && p.teacherId === event.teacherId && p.subject === event.subject);
      if (dup) return { ok: false, error: '该学生与老师在该科目已有进行中课程包' };
      const stu = s.students.find(x => x.studentId === event.studentId);
      const tch = s.teachers.find(x => x.teacherId === event.teacherId);
      const initN = Number(event.initialLessons || event.lessons || 10);
      const np = {
        packageId: 'pkg_' + nowMs(), studentId: event.studentId, studentName: (stu && stu.name) || event.studentId,
        teacherId: event.teacherId || 'tch_demo_001', teacherName: (tch && tch.name) || event.teacherId || '林知夏',
        subject: event.subject || '数学',
        initialLessons: initN, initialNote: event.initialNote || '首次建包录入', createdBy: '演示管理员', createdAt: nowMs(),
        totalLessons: initN, remainingLessons: initN, usedLessons: 0, giftCredits: 0,
        frozen: false, status: 'active', dataMode: 'demo', isDeleted: false, appendRecords: []
      };
      s.packages.unshift(np); save(s); return { ok: true, data: np };
    }
    if (act === 'deletePackage') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      if (p) { p.isDeleted = true; save(s); }
      return { ok: true };
    }
    if (act === 'softDeleteStudent') {
      const stu = s.students.find(x => x.studentId === event.studentId);
      if (stu) { stu.isDeleted = true; save(s); }
      return { ok: true };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'bookingService') {
    if (act === 'listBookings') return { ok: true, data: s.bookings.filter(b => !b.isDeleted) };
    if (act === 'requestBooking') {
      const studentId = event.studentId || 'stu_demo_001';
      const stu = s.students.find(x => x.studentId === studentId);
      const tch = s.teachers.find(x => x.teacherId === event.teacherId);
      const reqType = (event.type || event.courseType) === 'regular' ? 'regular' : 'trial';
      if (reqType === 'regular') {
        if (!stu || stu.converted !== true) {
          return { ok: false, code: 'REGULAR_NOT_CONVERTED', error: '该老师尚未将你标记为已转化，暂不可预约正课' };
        }
        const credits = s.packages.filter(p => !p.isDeleted && !p.frozen && p.studentId === studentId && p.teacherId === event.teacherId)
          .reduce((sum, p) => sum + Number(p.remainingLessons || 0), 0);
        if (credits <= 0) {
          return { ok: false, code: 'REGULAR_CREDITS_EMPTY', error: '当前正课课时余额不足，暂不可预约正课' };
        }
      } else {
        const trialCap = (s.config && Number(s.config.trialCap)) || 6;
        const trialCount = s.bookings.filter(b => !b.isDeleted && b.studentId === studentId && (b.type || b.courseType) === 'trial').length;
        if (trialCount >= trialCap) {
          return { ok: false, code: 'TRIAL_CAP_REACHED', error: '已达累计 ' + trialCap + ' 次试课上限' };
        }
      }
      const nb = {
        bookingId: 'bkg_' + nowMs(), studentId, studentName: (stu && stu.name) || '学员',
        teacherId: event.teacherId || 'tch_demo_001', teacherName: (tch && tch.name) || '任课老师',
        subject: event.subject || '数学', type: reqType, courseType: reqType,
        status: 'pending_teacher', preferredTime: event.preferredTime || '2027-01-03 19:00-20:00',
        replayUrl: '', replayExtractCode: '', classFeedback: '', homework: '',
        dataMode: 'demo', isDeleted: false
      };
      s.bookings.unshift(nb); save(s); return { ok: true, data: nb };
    }
    if (act === 'respondBookingRequest') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (!b) return { ok: false, error: '未找到约课申请' };
      const accepted = event.decision ? event.decision === 'accept' : Boolean(event.accept);
      const reason = String(event.reason || '').trim();
      if (!accepted && !reason) return { ok: false, error: '婉拒时请填写原因' };
      b.status = accepted ? 'confirmed' : 'declined';
      b.declineReason = accepted ? '' : reason;
      save(s); return { ok: true, data: b };
    }
    if (act === 'submitReceipt') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (!b) return { ok: false, error: '未找到约课记录' };
      const rcp = event.receipt && typeof event.receipt === 'object' ? event.receipt : event;
      const now = nowMs();
      b.status = 'receipt_sent';
      b.receiptId = 'rcp_' + now;
      b.replayUrl = String(rcp.replayUrl || '').trim();
      b.replayExtractCode = String(rcp.replayExtractCode || '').trim();
      b.classFeedback = String(rcp.classFeedback || '').trim();
      b.classInfo = String(rcp.classInfo || '').trim();
      b.classDate = String(rcp.classDate || '').trim();
      b.durationMinutes = Number(rcp.durationMinutes || 0);
      b.studentPerformance = String(rcp.studentPerformance || '').trim();
      b.homework = String(rcp.homework || '').trim();
      b.confirmedSentAt = now;
      b.replayExpiresAt = now + 7 * DAY;
      save(s);
      return { ok: true, data: b };
    }
    if (act === 'confirmConsumption' || act === 'confirmReceiptChoice') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (!b) return { ok: false, error: '未找到约课记录' };
      if (event.choice === 'complaint') {
        const stu = s.students.find(x => x.studentId === b.studentId);
        const tch = s.teachers.find(x => x.teacherId === b.teacherId);
        const cmp = {
          complaintId: 'cmp_' + nowMs(),
          studentId: b.studentId || 'stu_demo_001',
          studentName: (stu && stu.name) || b.studentName || '学员',
          teacherId: b.teacherId || event.teacherId || 'tch_demo_001',
          teacherName: (tch && tch.name) || b.teacherName || '任课老师',
          bookingId: b.bookingId,
          receiptId: b.receiptId || event.receiptId || '',
          issueDescription: String(event.issueDescription || event.reason || '').trim(),
          status: 'pending',
          createdAt: nowMs(), dataMode: 'demo', classificationPool: 'demo', isDeleted: false
        };
        if (!cmp.issueDescription) return { ok: false, error: '请填写具体问题或建议' };
        s.complaints.unshift(cmp);
        b.status = 'disputed';
        b.linkedComplaintId = cmp.complaintId;
        save(s);
        return { ok: true, data: { booking: b, complaint: cmp } };
      }
      const alreadyDone = b.consumptionConfirmed === true || b.status === 'completed';
      b.status = 'completed';
      b.consumptionConfirmed = true;
      let deductedPackageId = '';
      let remainingLessons = null;
      if (!alreadyDone) {
        const activePkgs = s.packages.filter(p => !p.isDeleted && !p.frozen && p.studentId === b.studentId && p.teacherId === b.teacherId && Number(p.remainingLessons || 0) > 0);
        const matchPkg = activePkgs.find(p => p.subject === b.subject) || activePkgs[0];
        if (matchPkg) {
          matchPkg.remainingLessons = Math.max(0, Number(matchPkg.remainingLessons || 0) - 1);
          matchPkg.usedLessons = Number(matchPkg.usedLessons || 0) + 1;
          deductedPackageId = matchPkg.packageId;
          remainingLessons = matchPkg.remainingLessons;
        }
      }
      save(s);
      return { ok: true, idempotent: alreadyDone, data: Object.assign({}, b, { deductedPackageId, remainingLessons }) };
    }
    if (act === 'getReplayAccess') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId || (event.receiptId && x.receiptId === event.receiptId));
      if (!b) return { ok: false, error: '未找到回执记录' };
      const expiresAt = b.replayExpiresAt || (b.confirmedSentAt ? b.confirmedSentAt + 7 * DAY : 0);
      const expired = Boolean(expiresAt && nowMs() > expiresAt);
      return {
        ok: true,
        data: {
          accessible: !expired && Boolean(b.replayUrl),
          expired,
          expiresAt,
          reason: expired ? '回放已超过 7 天保留期' : '',
          url: expired ? '' : (b.replayUrl || ''),
          extractCode: expired ? '' : (b.replayExtractCode || '')
        }
      };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  if (name === 'complaintService') {
    if (act === 'listComplaints') {
      return {
        ok: true,
        data: s.complaints.filter(c => !c.isDeleted).map(c => {
          const b = s.bookings.find(x => x.bookingId === c.bookingId) || {};
          const t = s.teachers.find(x => x.teacherId === c.teacherId) || {};
          return Object.assign({}, c, {
            teacherName: c.teacherName || t.name || '任课老师',
            subject: c.subject || b.subject || '课堂回执',
            statusLabel: statusLabel(c.status)
          });
        })
      };
    }
    if (act === 'submitComplaint') {
      const studentId = event.studentId || 'stu_demo_001';
      const stu = s.students.find(x => x.studentId === studentId);
      const tch = s.teachers.find(x => x.teacherId === (event.teacherId || 'tch_demo_001'));
      const nc = {
        complaintId: 'cmp_' + nowMs(), studentId, studentName: (stu && stu.name) || '学员',
        teacherId: event.teacherId || 'tch_demo_001', teacherName: (tch && tch.name) || '任课老师',
        bookingId: event.bookingId || 'bkg_demo_001', issueDescription: event.issueDescription || event.reason || '',
        status: 'pending', createdAt: nowMs(), dataMode: 'demo', isDeleted: false
      };
      s.complaints.unshift(nc); save(s); return { ok: true, data: nc };
    }
    if (act === 'withdrawComplaint') {
      const c = s.complaints.find(x => x.complaintId === event.complaintId);
      if (!c) return { ok: false, error: '未找到反馈记录' };
      c.status = 'withdrawn'; save(s);
      return { ok: true };
    }
    if (act === 'handleComplaint') {
      const c = s.complaints.find(x => x.complaintId === event.complaintId);
      if (!c) return { ok: false, error: '未找到反馈记录' };
      const beforeStatus = c.status;
      c.status = event.status || 'resolved';
      pushLog(s, '处理反馈', '投诉建议', 'complaint', c.complaintId, c.studentName + ' · ' + c.issueDescription, [{ field: '状态', before: beforeStatus, after: c.status }], true, { type: 'handleComplaint', complaintId: c.complaintId, beforeStatus });
      save(s);
      return { ok: true };
    }
    return { ok: false, error: '未知操作: ' + act };
  }

  return { ok: false, error: '未知服务: ' + name };
}

function getBadges() {
  const s = load();
  return {
    pendingTeachers: s.teachers.filter(t => !t.isDeleted && t.status === 'pending_review').length,
    anomalies: s.poolRecords.filter(u => u.classificationPool === 'unclassified').length + s.compensationRequests.filter(c => !c.isDeleted && c.status === 'pending').length,
    pendingReceipts: s.bookings.filter(b => !b.isDeleted && b.status === 'confirmed').length,
    pendingBookingReqs: s.bookings.filter(b => !b.isDeleted && b.status === 'pending_teacher').length,
    pendingConfirms: s.bookings.filter(b => !b.isDeleted && b.status === 'receipt_sent').length
  };
}

module.exports = { handle, getBadges };
