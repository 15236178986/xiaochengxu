'use strict';

const KEY = 'qb_demo_store_v1';

function nowMs() { return Date.now(); }
const DAY = 86400000;

function seed() {
  const t = nowMs();
  return {
    accounts: [
      { accountId: 'adm_demo_001', name: '演示管理员', role: 'admin', isRealAdmin: true, status: 'active', expiresAt: null, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-ADMIN', createdAt: t - 30 * DAY },
      { accountId: 'tch_demo_001', name: '林知夏', role: 'teacher', status: 'active', expiresAt: t + 90 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-101', createdAt: t - 25 * DAY },
      { accountId: 'tch_demo_002', name: '陈思远', role: 'teacher', status: 'active', expiresAt: t + 60 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-102', createdAt: t - 18 * DAY },
      { accountId: 'tch_demo_003', name: '周明哲', role: 'teacher', status: 'active', expiresAt: t + 30 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-TCH-103', createdAt: t - 3 * DAY },
      { accountId: 'stu_demo_001', name: '王乐乐', role: 'student', status: 'active', expiresAt: t + 120 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-STU-201', createdAt: t - 20 * DAY },
      { accountId: 'stu_demo_002', name: '李安然', role: 'student', status: 'active', expiresAt: t + 80 * DAY, dataMode: 'demo', classificationPool: 'demo', inviteCode: 'QB-STU-202', createdAt: t - 12 * DAY }
    ],
    teachers: [
      {
        teacherId: 'tch_demo_001', name: '林知夏', school: '清华大学 · 应用数学系', major: '应用数学', gradeLabel: '研二',
        subjects: ['数学', '物理'], grades: '小学 / 初中 / 高中', status: 'active', reviewStatus: 'approved',
        listed: true, level: 'A', giftQuota: 3, experienceYears: '4 年', studentCount: 38,
        motto: '先懂为什么，再练怎么做', bio: '擅长用生活化模型拆解压轴函数与几何辅助线，帮助学生建立解题直觉。',
        highlights: ['所带初三学员期中数学平均提分 21 分', '擅长一对一错题归因与考前冲刺'],
        cases: [{ title: '八年级函数逆袭', desc: '8 周从 72 分稳步提升到 96 分' }],
        videos: [{ title: '二次函数压轴拆解（精选）', platform: '腾讯会议', duration: '08:20', url: 'https://meeting.tencent.com/demo1' }],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        teacherId: 'tch_demo_002', name: '陈思远', school: '北京大学 · 外国语学院', major: '英语语言文学', gradeLabel: '大四',
        subjects: ['英语'], grades: '小学 / 初中 / 高中', status: 'active', reviewStatus: 'approved',
        listed: true, level: 'B', giftQuota: 2, experienceYears: '3 年', studentCount: 24,
        motto: '把阅读和写作变成可拆解的积木', bio: '专注中考/高考阅读长难句与写作框架训练，课堂互动节奏明快。',
        highlights: ['英语专八优秀', '擅长听力精听与写作升格'],
        cases: [{ title: '高二英语写作突破', desc: '从 13 分提升到 21 分（满分 25）' }],
        videos: [{ title: '长难句三步定位法', platform: '腾讯会议', duration: '06:45', url: 'https://meeting.tencent.com/demo2' }],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        teacherId: 'tch_demo_003', name: '周明哲', school: '复旦大学 · 物理学系', major: '物理学', gradeLabel: '大三',
        subjects: ['物理', '化学'], grades: '初中 / 高中', status: 'pending_review', reviewStatus: 'pending',
        listed: false, level: 'C', giftQuota: 1, experienceYears: '1 年', studentCount: 6,
        motto: '实验直觉配合严谨受力分析', bio: '擅长力学与电磁学模型梳理，试讲思路清晰。',
        highlights: ['全国物理竞赛省一'],
        cases: [],
        videos: [],
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    students: [
      {
        studentId: 'stu_demo_001', name: '王乐乐', grade: '八年级', subjects: ['数学', '英语'],
        status: 'active', isConverted: true, trialCount: 2, compensationCredits: 1,
        targetGoal: '期末数学冲刺 95+', parentNote: '周六上午时间最稳定',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        studentId: 'stu_demo_002', name: '李安然', grade: '七年级', subjects: ['数学'],
        status: 'active', isConverted: false, trialCount: 1, compensationCredits: 0,
        targetGoal: '夯实几何证明基础', parentNote: '希望先体验 1-2 次试课',
        dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    packages: [
      {
        packageId: 'pkg_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学',
        initialLessons: 12, totalLessons: 16, remainingLessons: 10, usedLessons: 6, giftLessons: 2,
        status: 'active', dataMode: 'demo', classificationPool: 'demo', isDeleted: false,
        appendRecords: [
          { recordId: 'app_demo_1', type: 'topUp', delta: 4, note: '期中续费追加', operatorName: '演示管理员', createdAt: t - 5 * DAY, undone: false }
        ]
      },
      {
        packageId: 'pkg_demo_002', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_002', teacherName: '陈思远', subject: '英语',
        initialLessons: 8, totalLessons: 8, remainingLessons: 5, usedLessons: 3, giftLessons: 1,
        status: 'active', dataMode: 'demo', classificationPool: 'demo', isDeleted: false,
        appendRecords: []
      }
    ],
    bookings: [
      {
        bookingId: 'bkg_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学', courseType: 'regular',
        status: 'completed', scheduleText: '2026-12-28 19:00-20:00',
        receiptStatus: 'submitted', confirmStatus: 'pending', replayUrl: 'https://meeting.tencent.com/replay-demo-1',
        extractCode: 'QB26', confirmedSentAt: t - 1 * DAY, summary: '完成一次函数综合压轴第 1-3 题讲解',
        homework: '完成错题本第 12-15 题并拍照上传', dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        bookingId: 'bkg_demo_002', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_002', teacherName: '陈思远', subject: '英语', courseType: 'regular',
        status: 'confirmed', scheduleText: '2026-12-31 10:00-11:00',
        receiptStatus: 'pending', confirmStatus: 'pending', replayUrl: '',
        extractCode: '', summary: '', homework: '', dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      },
      {
        bookingId: 'bkg_demo_003', studentId: 'stu_demo_002', studentName: '李安然',
        teacherId: 'tch_demo_001', teacherName: '林知夏', subject: '数学', courseType: 'trial',
        status: 'requested', scheduleText: '2027-01-02 14:00-15:00',
        receiptStatus: 'pending', confirmStatus: 'pending', replayUrl: '',
        extractCode: '', summary: '', homework: '', dataMode: 'demo', classificationPool: 'demo', isDeleted: false
      }
    ],
    complaints: [
      {
        complaintId: 'cmp_demo_001', studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: 'tch_demo_001', teacherName: '林知夏', bookingId: 'bkg_demo_001',
        reason: '回放链接提示需要提取码，希望核对一下。', status: 'pending',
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
    unclassified: [
      {
        recordId: 'unc_demo_001', collection: 'bookings', title: '未归属课程记录 · 数学体验课',
        summary: '导入时缺少 dataMode 字段', classificationPool: 'unclassified', dataMode: 'unclassified', createdAt: t - 2 * DAY
      }
    ],
    logs: [
      {
        logId: 'log_demo_001', action: 'topUpPackage', operatorName: '演示管理员', targetType: 'lessonPackage',
        targetId: 'pkg_demo_001', summary: '为王乐乐数学课程包追加 4 课时', before: { totalLessons: 12 }, after: { totalLessons: 16 },
        createdAt: t - 5 * DAY, dataMode: 'demo', undone: false
      }
    ]
  };
}

function load() {
  try {
    const raw = wx.getStorageSync(KEY);
    if (raw && raw.accounts) return raw;
  } catch (e) {}
  const s = seed();
  save(s);
  return s;
}

function save(s) {
  try { wx.setStorageSync(KEY, s); } catch (e) {}
}

function pushLog(s, action, targetType, targetId, summary, before, after) {
  s.logs.unshift({
    logId: 'log_' + nowMs(),
    action, operatorName: '演示管理员', targetType, targetId, summary,
    before: before || null, after: after || null,
    createdAt: nowMs(), dataMode: 'demo', undone: false
  });
}

function handle(name, event = {}) {
  const s = load();
  const act = event.action;

  if (name === 'authService') {
    if (act === 'getSession') {
      return { ok: true, version: '1.0.0', dataMode: 'demo', isRealAdmin: true, role: 'admin', name: '演示管理员', loginAllowed: true };
    }
    if (act === 'switchView') return { ok: true, activeViewRole: event.viewRole || 'admin' };
    if (act === 'issueInviteCode' || act === 'voidAndReissueInviteCode') {
      const code = 'QB-' + (event.targetRole === 'teacher' ? 'TCH' : 'STU') + '-' + nowMs().toString(36).toUpperCase().slice(-5);
      return { ok: true, data: { code, targetRole: event.targetRole || 'student', status: 'active' } };
    }
    return { ok: true };
  }

  if (name === 'dataService') {
    if (act === 'getOverview') {
      return {
        ok: true, dataMode: 'demo',
        activeTeachers: s.teachers.filter(t => !t.isDeleted && t.status !== 'pending_review').length,
        pendingReviewTeachers: s.teachers.filter(t => !t.isDeleted && (t.status === 'pending_review' || t.reviewStatus === 'pending')).length,
        pendingComplaints: s.complaints.filter(c => !c.isDeleted && c.status === 'pending').length,
        pendingCompensations: s.compensationRequests.filter(c => !c.isDeleted && c.status === 'pending').length,
        unclassifiedCount: s.unclassified.filter(u => u.classificationPool === 'unclassified').length,
        operationLogCount: s.logs.length
      };
    }
    if (act === 'listCompensationRequests') {
      const list = event.status ? s.compensationRequests.filter(x => x.status === event.status) : s.compensationRequests;
      return { ok: true, data: list };
    }
    if (act === 'approveCompensationRequest') {
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (!r) return { ok: false, error: '未找到补课申请' };
      r.status = 'approved';
      const stu = s.students.find(x => x.studentId === r.studentId);
      if (stu) stu.compensationCredits = (stu.compensationCredits || 0) + Number(r.hours || 0);
      pushLog(s, 'approveCompensation', 'compensation', r.requestId, '批准补课申请 ' + r.studentName + ' +' + r.hours + 'h');
      save(s); return { ok: true, data: r };
    }
    if (act === 'rejectCompensationRequest') {
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (!r) return { ok: false, error: '未找到补课申请' };
      r.status = 'rejected'; r.rejectReason = event.reason || '';
      pushLog(s, 'rejectCompensation', 'compensation', r.requestId, '驳回补课申请 ' + r.studentName);
      save(s); return { ok: true, data: r };
    }
    if (act === 'listOperationLogs') return { ok: true, data: s.logs };
    if (act === 'scanUnclassified') return { ok: true, data: s.unclassified.filter(u => u.classificationPool === 'unclassified') };
    if (act === 'migrateRecordPool') {
      const u = s.unclassified.find(x => x.recordId === event.recordId);
      if (u) { u.classificationPool = event.targetPool || 'demo'; u.dataMode = event.targetPool || 'demo'; }
      pushLog(s, 'migrateRecordPool', 'record', event.recordId, '迁移数据池至 ' + (event.targetPool || 'demo'));
      save(s); return { ok: true };
    }
    if (act === 'undoOperation') {
      const l = s.logs.find(x => x.logId === event.logId);
      if (l) l.undone = true;
      save(s); return { ok: true };
    }
  }

  if (name === 'accountService') {
    if (act === 'listAccounts') return { ok: true, data: s.accounts.filter(a => !a.isDeleted) };
    if (act === 'getAccountDetail') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      return a ? { ok: true, data: a } : { ok: false, error: '账号不存在' };
    }
    if (act === 'adjustExpiry' || act === 'renewAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (!a) return { ok: false, error: '账号不存在' };
      a.expiresAt = event.expiresAt || ((a.expiresAt || nowMs()) + Number(event.days || 30) * DAY);
      pushLog(s, act, 'account', a.accountId, '调整有效期：' + a.name);
      save(s); return { ok: true, data: a };
    }
    if (act === 'disableAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) a.status = 'disabled';
      save(s); return { ok: true };
    }
    if (act === 'restoreAccount' || act === 'restoreDeletedAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) { a.status = 'active'; a.isDeleted = false; }
      save(s); return { ok: true };
    }
    if (act === 'softDeleteAccount') {
      const a = s.accounts.find(x => x.accountId === event.accountId);
      if (a) a.isDeleted = true;
      save(s); return { ok: true };
    }
  }

  if (name === 'teacherService') {
    if (act === 'listTeachers') {
      let list = s.teachers.filter(t => !t.isDeleted);
      if (event.tab === 'review') list = list.filter(t => t.status === 'pending_review' || t.reviewStatus === 'pending');
      else if (event.tab === 'normal') list = list.filter(t => t.status !== 'pending_review');
      return { ok: true, data: list };
    }
    if (act === 'getTeacherDetail') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId) || s.teachers[0];
      return { ok: true, data: t };
    }
    if (act === 'updateTeacherLevel') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) t.level = event.level;
      save(s); return { ok: true, data: t };
    }
    if (act === 'setGiftQuota') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) t.giftQuota = Number(event.giftQuota || 0);
      save(s); return { ok: true, data: t };
    }
    if (act === 'updateTeacherStatus') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) { t.status = event.status || 'active'; t.reviewStatus = event.status === 'active' ? 'approved' : 'pending'; if (event.listed !== undefined) t.listed = !!event.listed; }
      save(s); return { ok: true, data: t };
    }
    if (act === 'updateTeacherProfile') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId) || s.teachers[0];
      if (t) Object.assign(t, event.profile || {});
      save(s); return { ok: true, data: t };
    }
    if (act === 'toggleConversionStatus') {
      const stu = s.students.find(x => x.studentId === event.studentId);
      if (stu) stu.isConverted = !!event.isConverted;
      save(s); return { ok: true, data: stu };
    }
    if (act === 'submitCompensationRequest') {
      const r = {
        requestId: 'creq_' + nowMs(), teacherId: event.teacherId || 'tch_demo_001', teacherName: '林知夏',
        studentId: event.studentId || 'stu_demo_001', studentName: event.studentName || '王乐乐',
        hours: Number(event.hours || 1), reason: event.reason || '', status: 'pending',
        createdAt: nowMs(), dataMode: 'demo', isDeleted: false
      };
      s.compensationRequests.unshift(r);
      save(s); return { ok: true, data: r };
    }
    if (act === 'listMyCompensationRequests') return { ok: true, data: s.compensationRequests.filter(x => !x.isDeleted) };
    if (act === 'withdrawCompensationRequest') {
      const r = s.compensationRequests.find(x => x.requestId === event.requestId);
      if (r) r.status = 'withdrawn';
      save(s); return { ok: true };
    }
    if (act === 'softDeleteTeacher') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) t.isDeleted = true;
      save(s); return { ok: true };
    }
    if (act === 'restoreTeacher') {
      const t = s.teachers.find(x => x.teacherId === event.teacherId);
      if (t) t.isDeleted = false;
      save(s); return { ok: true };
    }
  }

  if (name === 'studentService') {
    if (act === 'listStudents') return { ok: true, data: s.students.filter(x => !x.isDeleted) };
    if (act === 'getStudentDetail') {
      const stu = s.students.find(x => x.studentId === event.studentId) || s.students[0];
      const pkgs = s.packages.filter(p => !p.isDeleted && p.studentId === stu.studentId);
      return { ok: true, data: Object.assign({}, stu, { packages: pkgs }) };
    }
    if (act === 'topUpPackage') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      if (!p) return { ok: false, error: '课程包不存在' };
      const d = Number(event.delta || event.hours || 0);
      p.totalLessons += d; p.remainingLessons += d;
      p.appendRecords.unshift({ recordId: 'app_' + nowMs(), type: 'topUp', delta: d, note: event.note || '追加课时', operatorName: '演示管理员', createdAt: nowMs(), undone: false });
      pushLog(s, 'topUpPackage', 'lessonPackage', p.packageId, '追加 ' + d + ' 课时');
      save(s); return { ok: true, data: p };
    }
    if (act === 'undoAppendRecord') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      const r = p && p.appendRecords.find(x => x.recordId === event.recordId);
      if (r && !r.undone) { r.undone = true; p.totalLessons -= r.delta; p.remainingLessons -= r.delta; }
      save(s); return { ok: true, data: p };
    }
    if (act === 'createLessonPackage') {
      const np = {
        packageId: 'pkg_' + nowMs(), studentId: event.studentId, studentName: event.studentName || '王乐乐',
        teacherId: event.teacherId || 'tch_demo_001', teacherName: event.teacherName || '林知夏',
        subject: event.subject || '数学', initialLessons: Number(event.lessons || 10),
        totalLessons: Number(event.lessons || 10), remainingLessons: Number(event.lessons || 10), usedLessons: 0,
        giftLessons: 0, status: 'active', dataMode: 'demo', isDeleted: false, appendRecords: []
      };
      s.packages.unshift(np); save(s); return { ok: true, data: np };
    }
    if (act === 'deletePackage') {
      const p = s.packages.find(x => x.packageId === event.packageId);
      if (p) p.isDeleted = true;
      save(s); return { ok: true };
    }
    if (act === 'softDeleteStudent') {
      const stu = s.students.find(x => x.studentId === event.studentId);
      if (stu) stu.isDeleted = true;
      save(s); return { ok: true };
    }
  }

  if (name === 'bookingService') {
    if (act === 'listBookings') return { ok: true, data: s.bookings.filter(b => !b.isDeleted) };
    if (act === 'requestBooking') {
      const nb = {
        bookingId: 'bkg_' + nowMs(), studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: event.teacherId || 'tch_demo_001', teacherName: event.teacherName || '林知夏',
        subject: event.subject || '数学', courseType: event.courseType || 'trial',
        status: 'requested', scheduleText: event.scheduleText || '2027-01-03 19:00-20:00',
        receiptStatus: 'pending', confirmStatus: 'pending', replayUrl: '', extractCode: '',
        dataMode: 'demo', isDeleted: false
      };
      s.bookings.unshift(nb); save(s); return { ok: true, data: nb };
    }
    if (act === 'respondBookingRequest') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (b) b.status = event.accept ? 'confirmed' : 'declined';
      save(s); return { ok: true, data: b };
    }
    if (act === 'submitReceipt') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (b) { b.receiptStatus = 'submitted'; b.status = 'completed'; b.summary = event.summary || ''; b.homework = event.homework || ''; b.replayUrl = event.replayUrl || ''; b.extractCode = event.extractCode || ''; b.confirmedSentAt = nowMs(); }
      save(s); return { ok: true, data: b };
    }
    if (act === 'confirmConsumption' || act === 'confirmReceiptChoice') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      if (b) b.confirmStatus = event.choice === 'complaint' ? 'complaint' : 'confirmed';
      save(s); return { ok: true, data: b };
    }
    if (act === 'getReplayAccess') {
      const b = s.bookings.find(x => x.bookingId === event.bookingId);
      return { ok: true, data: { url: (b && b.replayUrl) || '', extractCode: (b && b.extractCode) || '', expired: false } };
    }
  }

  if (name === 'complaintService') {
    if (act === 'listComplaints') return { ok: true, data: s.complaints.filter(c => !c.isDeleted) };
    if (act === 'submitComplaint') {
      const nc = {
        complaintId: 'cmp_' + nowMs(), studentId: 'stu_demo_001', studentName: '王乐乐',
        teacherId: event.teacherId || 'tch_demo_001', teacherName: event.teacherName || '林知夏',
        bookingId: event.bookingId || 'bkg_demo_001', reason: event.reason || '',
        status: 'pending', createdAt: nowMs(), dataMode: 'demo', isDeleted: false
      };
      s.complaints.unshift(nc); save(s); return { ok: true, data: nc };
    }
    if (act === 'withdrawComplaint') {
      const c = s.complaints.find(x => x.complaintId === event.complaintId);
      if (c) c.status = 'withdrawn';
      save(s); return { ok: true };
    }
    if (act === 'handleComplaint') {
      const c = s.complaints.find(x => x.complaintId === event.complaintId);
      if (c) c.status = event.status || 'resolved';
      save(s); return { ok: true };
    }
  }

  return { ok: true, data: [] };
}

function getBadges() {
  const s = load();
  return {
    pendingTeachers: s.teachers.filter(t => !t.isDeleted && (t.status === 'pending_review' || t.reviewStatus === 'pending')).length,
    anomalies: s.unclassified.filter(u => u.classificationPool === 'unclassified').length + s.compensationRequests.filter(c => !c.isDeleted && c.status === 'pending').length,
    pendingReceipts: s.bookings.filter(b => !b.isDeleted && b.status === 'confirmed' && b.receiptStatus === 'pending').length,
    pendingBookingReqs: s.bookings.filter(b => !b.isDeleted && b.status === 'requested').length,
    pendingConfirms: s.bookings.filter(b => !b.isDeleted && b.receiptStatus === 'submitted' && b.confirmStatus === 'pending').length
  };
}

module.exports = { handle, getBadges };
