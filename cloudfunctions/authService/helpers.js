'use strict';

/**
 * 青伴课堂小程序 1.0 — 公共校验与业务规则工具
 * 版本：1.0.0
 */

const APP_VERSION = '1.0.0';

const DATA_MODES = Object.freeze({
  DEMO: 'demo',
  REAL: 'real'
});

const CLASSIFICATION_POOLS = Object.freeze({
  REAL: 'real',
  DEMO: 'demo',
  UNCLASSIFIED: 'unclassified',
  ARCHIVED: 'archived'
});

const POOL_LABELS = Object.freeze({
  real: '真实数据',
  demo: '演示数据',
  unclassified: '待处理异常',
  archived: '已归档'
});

const ROLES = Object.freeze({
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student'
});

const PACKAGE_STATUS = Object.freeze({
  ACTIVE: 'active',
  PENDING_CLOSE: 'pending_close',
  CLOSED: 'closed'
});

const BOOKING_STATUS = Object.freeze({
  PENDING_TEACHER: 'pending_teacher',
  CONFIRMED: 'confirmed',
  DECLINED: 'declined',
  RECEIPT_PENDING: 'receipt_pending',
  RECEIPT_SENT: 'receipt_sent',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  FROZEN: 'frozen'
});

const BOOKING_REQUEST_TYPES = Object.freeze({
  TRIAL: 'trial',
  REGULAR: 'regular'
});

const RECEIPT_CHOICES = Object.freeze({
  NORMAL: 'normal',
  COMPLAINT: 'complaint'
});

const COMPLAINT_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  RESOLVED: 'resolved',
  WITHDRAWN: 'withdrawn'
});

const COMPENSATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn'
});

const CONVERSION_STATUS = Object.freeze({
  CONVERTED: 'converted',
  FOLLOWING: 'following',
  NOT_CONVERTED: 'not_converted'
});

const TEACHER_LEVELS = Object.freeze(['A', 'B', 'C', 'D']);

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const REPLAY_TTL_MS = 7 * DAY_MS; // 7 天回放有效期：回执确认发送时间 + 7 天
const AUTO_CONFIRM_MS = 48 * HOUR_MS; // 48 小时家长超时自动确认消课
const AUDIT_AUTO_RELEASE_MS = 24 * HOUR_MS; // 24 小时审核超时自动放行
const TRIAL_CAP = 6; // 试课累计上限 6 次

const QUOTA_TERMS = Object.freeze({
  TRIAL: '试课额度',
  COMPENSATION: '补偿试课额度',
  REGULAR: '正课课时'
});

const VIDEO_PLATFORM_ALLOWLIST = Object.freeze([
  {
    id: 'tencent_meeting',
    name: '腾讯会议回放',
    domains: ['meeting.tencent.com', 'voovmeeting.com'],
    priority: 1,
    directJumpEnabled: true,
    verifiedOnDevice: false
  },
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    domains: ['bilibili.com', 'b23.tv'],
    priority: 2,
    directJumpEnabled: false,
    verifiedOnDevice: false
  },
  {
    id: 'baidu_netdisk',
    name: '百度网盘',
    domains: ['pan.baidu.com'],
    priority: 3,
    directJumpEnabled: false,
    verifiedOnDevice: false
  }
]);

const SENSITIVE_WORD_PATTERNS = [
  /1[3-9]\d{9}/g,
  /微[信信号]?\s*[:：]?\s*[a-zA-Z0-9_-]{5,}/gi,
  /\bwechat\b\s*[:：]?\s*[a-zA-Z0-9_-]{4,}/gi,
  /\bvx\b\s*[:：]?\s*[a-zA-Z0-9_-]{4,}/gi,
  /\bqq\b\s*[:：]?\s*\d{5,12}/gi,
  /私加|加我微信|线下转账|私下付款|微信转账|支付宝转账/g
];

function createError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function normalizeDataMode(requestedMode, caller) {
  const isRealAdmin = Boolean(caller && caller.isRealAdmin === true && caller.role === ROLES.ADMIN);
  if (!isRealAdmin) {
    return caller && caller.boundDataMode === DATA_MODES.DEMO ? DATA_MODES.DEMO : DATA_MODES.REAL;
  }
  if (requestedMode === DATA_MODES.DEMO || requestedMode === DATA_MODES.REAL) {
    return requestedMode;
  }
  return DATA_MODES.DEMO;
}

function assertRealAdmin(caller) {
  if (!caller || caller.role !== ROLES.ADMIN || caller.isRealAdmin !== true) {
    throw createError('FORBIDDEN', '仅真实管理员可执行此操作');
  }
}

function assertRole(caller, allowedRoles) {
  if (!caller || !allowedRoles.includes(caller.role)) {
    throw createError('FORBIDDEN', '当前账号无权执行此操作');
  }
}

function filterActiveRecords(records) {
  if (!Array.isArray(records)) return [];
  return records.filter((item) => item && item.isDeleted !== true);
}

function filterByDataMode(records, dataMode, includeDeleted = false) {
  if (!Array.isArray(records)) return [];
  const mode = dataMode === DATA_MODES.DEMO ? DATA_MODES.DEMO : DATA_MODES.REAL;
  return records.filter((item) => {
    if (!item) return false;
    if (item.dataMode !== mode) return false;
    if (!includeDeleted && item.isDeleted === true) return false;
    return true;
  });
}

function buildDataModeQuery(extraQuery, dataMode, includeDeleted = false) {
  const mode = dataMode === DATA_MODES.DEMO ? DATA_MODES.DEMO : DATA_MODES.REAL;
  const query = Object.assign({}, extraQuery || {}, { dataMode: mode });
  if (!includeDeleted) {
    query.isDeleted = false;
  }
  return query;
}

function isAccountExpired(account, nowMs = Date.now()) {
  if (!account) return true;
  if (account.role === ROLES.ADMIN) return false;
  if (!account.expiresAt) return false;
  const expiryMs = typeof account.expiresAt === 'number' ? account.expiresAt : Date.parse(account.expiresAt);
  if (Number.isNaN(expiryMs)) return false;
  return nowMs > expiryMs;
}

function isAccountLoginAllowed(account, nowMs = Date.now()) {
  if (!account || account.isDeleted === true) return false;
  if (account.role === ROLES.ADMIN) return account.status !== 'disabled';
  if (account.status === 'disabled' || account.status === 'expired') return false;
  if (isAccountExpired(account, nowMs)) return false;
  return true;
}

function assertCanIssueOrRedeemInvite({ actor, targetAccountId, targetRole, action = 'issue' }) {
  if (action === 'issue') {
    assertRealAdmin(actor);
    if (targetAccountId && actor.accountId && targetAccountId === actor.accountId && targetRole !== ROLES.ADMIN) {
      throw createError('ADMIN_SELF_LOCK_PREVENTED', '禁止管理员给自己发放覆盖身份的邀请码');
    }
    if (targetRole === ROLES.ADMIN) {
      throw createError('ADMIN_INVITE_FORBIDDEN', '禁止通过邀请码发放或覆盖管理员身份');
    }
    return true;
  }
  if (action === 'redeem') {
    if (actor && actor.role === ROLES.ADMIN) {
      throw createError('ADMIN_SELF_LOCK_PREVENTED', '管理员账号禁止核销邀请码，防止误锁管理端');
    }
    return true;
  }
  throw createError('INVALID_ACTION', '未知的邀请码操作类型');
}

function isInviteCodeValid(invite, nowMs = Date.now()) {
  if (!invite || invite.isDeleted === true) return false;
  if (invite.status !== 'active') return false;
  if (invite.expiresAt) {
    const expiryMs = typeof invite.expiresAt === 'number' ? invite.expiresAt : Date.parse(invite.expiresAt);
    if (!Number.isNaN(expiryMs) && nowMs > expiryMs) return false;
  }
  return true;
}

function buildDeactivationEffects({ accountId, role, bookings = [], packages = [], nowMs = Date.now() }) {
  const isTargetBooking = (b) => {
    if (!b || b.isDeleted === true) return false;
    return role === ROLES.TEACHER ? b.teacherId === accountId : b.studentId === accountId;
  };
  const isTargetPackage = (p) => {
    if (!p || p.isDeleted === true) return false;
    return role === ROLES.TEACHER ? p.teacherId === accountId : p.studentId === accountId;
  };

  const frozenPackageIds = [];
  const cancelledBookingIds = [];
  const preservedFinishedBookingIds = [];

  for (const pkg of packages) {
    if (!isTargetPackage(pkg)) continue;
    if (pkg.status === PACKAGE_STATUS.ACTIVE && Number(pkg.remainingLessons) > 0) {
      frozenPackageIds.push(pkg.packageId);
    }
  }

  for (const b of bookings) {
    if (!isTargetBooking(b)) continue;
    const isFinished = b.classFinished === true || b.status === BOOKING_STATUS.RECEIPT_PENDING || b.status === BOOKING_STATUS.RECEIPT_SENT;
    if (b.status === BOOKING_STATUS.COMPLETED || b.status === BOOKING_STATUS.CANCELLED || b.status === BOOKING_STATUS.DECLINED) {
      continue;
    }
    if (isFinished) {
      preservedFinishedBookingIds.push(b.bookingId);
    } else if (b.status === BOOKING_STATUS.PENDING_TEACHER || b.status === BOOKING_STATUS.CONFIRMED) {
      cancelledBookingIds.push(b.bookingId);
    }
  }

  return {
    effectiveAt: nowMs,
    frozenPackageIds,
    cancelledBookingIds,
    preservedFinishedBookingIds
  };
}

function calcReplayExpiry(receiptConfirmedSentAt) {
  if (!receiptConfirmedSentAt) return null;
  const startMs = typeof receiptConfirmedSentAt === 'number'
    ? receiptConfirmedSentAt
    : Date.parse(receiptConfirmedSentAt);
  if (Number.isNaN(startMs)) return null;
  return startMs + REPLAY_TTL_MS;
}

function isReplayAccessible(receipt, nowMs = Date.now()) {
  if (!receipt || !receipt.confirmedSentAt || !receipt.replayUrl) {
    return { accessible: false, reason: '回执尚未确认发送', expiresAt: null };
  }
  const expiresAt = receipt.replayExpiresAt || calcReplayExpiry(receipt.confirmedSentAt);
  if (!expiresAt || nowMs > expiresAt) {
    return { accessible: false, reason: '回放保留 7 天，当前已过有效期', expiresAt };
  }
  return { accessible: true, reason: '', expiresAt };
}

function validateTeacherReceiptInput(payload) {
  const requiredFields = [
    { key: 'replayUrl', label: '回放链接' },
    { key: 'classFeedback', label: '课堂反馈' },
    { key: 'classInfo', label: '课堂信息' },
    { key: 'classDate', label: '上课日期' },
    { key: 'durationMinutes', label: '课堂时长' },
    { key: 'studentPerformance', label: '学生表现' },
    { key: 'homework', label: '课后作业' }
  ];
  const missing = [];
  for (const field of requiredFields) {
    const val = payload ? payload[field.key] : undefined;
    if (val === undefined || val === null || String(val).trim() === '') {
      missing.push(field.label);
    }
  }
  if (payload && payload.durationMinutes !== undefined && Number(payload.durationMinutes) <= 0) {
    missing.push('课堂时长（须大于 0 分钟）');
  }
  return {
    valid: missing.length === 0,
    missingFields: missing
  };
}

function hasActivePackage(packages, studentId, teacherId, subject, dataMode) {
  return filterByDataMode(packages, dataMode).some(
    (p) =>
      p.studentId === studentId &&
      p.teacherId === teacherId &&
      p.subject === subject &&
      p.status === PACKAGE_STATUS.ACTIVE
  );
}

function applyPackageTopUp(pkg, deltaLessons, operatorName, note = '', nowMs = Date.now()) {
  const delta = Number(deltaLessons);
  if (!pkg || pkg.status !== PACKAGE_STATUS.ACTIVE) {
    throw createError('PACKAGE_NOT_ACTIVE', '仅进行中的课程包支持追加课时');
  }
  if (!Number.isFinite(delta) || delta <= 0) {
    throw createError('INVALID_DELTA', '追加课时必须为大于 0 的数字');
  }
  const initialLessons = typeof pkg.initialLessons === 'number' ? pkg.initialLessons : Number(pkg.totalLessons || 0);
  const nextTotal = Number(pkg.totalLessons || 0) + delta;
  const nextRemaining = Number(pkg.remainingLessons || 0) + delta;
  const record = {
    recordId: `topup_${nowMs}_${Math.floor(Math.random() * 10000)}`,
    deltaLessons: delta,
    beforeTotal: Number(pkg.totalLessons || 0),
    afterTotal: nextTotal,
    beforeRemaining: Number(pkg.remainingLessons || 0),
    afterRemaining: nextRemaining,
    operatorName: operatorName || '管理员',
    note: String(note || ''),
    undone: false,
    createdAt: nowMs
  };
  return Object.assign({}, pkg, {
    initialLessons,
    totalLessons: nextTotal,
    remainingLessons: nextRemaining,
    appendRecords: [...(Array.isArray(pkg.appendRecords) ? pkg.appendRecords : []), record],
    updatedAt: nowMs
  });
}

function undoAppendRecord(pkg, recordId, nowMs = Date.now()) {
  const records = Array.isArray(pkg && pkg.appendRecords) ? pkg.appendRecords : [];
  const target = records.find((r) => r.recordId === recordId);
  if (!target) {
    throw createError('APPEND_RECORD_NOT_FOUND', '未找到对应的追加记录');
  }
  if (target.undone) {
    throw createError('ALREADY_UNDONE', '该追加记录已撤销');
  }
  const delta = Number(target.deltaLessons || 0);
  const nextTotal = Math.max(0, Number(pkg.totalLessons || 0) - delta);
  const nextRemaining = Math.max(0, Number(pkg.remainingLessons || 0) - delta);
  const nextRecords = records.map((r) => (
    r.recordId === recordId ? Object.assign({}, r, { undone: true, undoneAt: nowMs }) : r
  ));
  return Object.assign({}, pkg, {
    totalLessons: nextTotal,
    remainingLessons: nextRemaining,
    appendRecords: nextRecords,
    updatedAt: nowMs
  });
}

function modifyRemainingLessons(pkg, newRemaining, operatorName, note = '', nowMs = Date.now()) {
  const targetRemaining = Number(newRemaining);
  if (!Number.isFinite(targetRemaining) || targetRemaining < 0) {
    throw createError('INVALID_REMAINING', '剩余课时必须为不小于 0 的数字');
  }
  const currentRemaining = Number(pkg.remainingLessons || 0);
  const delta = targetRemaining - currentRemaining;
  const initialLessons = typeof pkg.initialLessons === 'number' ? pkg.initialLessons : Number(pkg.totalLessons || 0);
  const nextTotal = Math.max(0, Number(pkg.totalLessons || 0) + delta);
  const snapshot = {
    snapshotId: `change_${nowMs}_${Math.floor(Math.random() * 10000)}`,
    beforeRemaining: currentRemaining,
    afterRemaining: targetRemaining,
    deltaLessons: delta,
    beforeTotal: Number(pkg.totalLessons || 0),
    afterTotal: nextTotal,
    operatorName: operatorName || '管理员',
    note: String(note || ''),
    createdAt: nowMs
  };
  return Object.assign({}, pkg, {
    initialLessons,
    totalLessons: nextTotal,
    remainingLessons: targetRemaining,
    changeSnapshots: [...(Array.isArray(pkg.changeSnapshots) ? pkg.changeSnapshots : []), snapshot],
    updatedAt: nowMs
  });
}

function evaluateTrialEligibility(usedTrialCount) {
  const count = Number(usedTrialCount || 0);
  if (count >= TRIAL_CAP) {
    return { allowed: false, nextIndex: count + 1, reason: '已达累计 6 次试课上限', internalTier: 'capped' };
  }
  const nextIndex = count + 1;
  const internalTier = nextIndex === 1 ? 'tier_1_free' : nextIndex <= 3 ? 'tier_2_3' : 'tier_4_6';
  return { allowed: true, nextIndex, reason: '', internalTier };
}

function evaluateRegularBookingGate({ converted, regularCredits }) {
  const credits = Number(regularCredits || 0);
  if (converted !== true) {
    return {
      allowed: false,
      code: 'REGULAR_NOT_CONVERTED',
      reason: '该老师尚未将你标记为已转化，暂不可预约正课'
    };
  }
  if (!Number.isFinite(credits) || credits <= 0) {
    return {
      allowed: false,
      code: 'REGULAR_CREDITS_EMPTY',
      reason: '当前正课课时余额不足，暂不可预约正课'
    };
  }
  return { allowed: true, code: 'OK', reason: '' };
}

function validateBookingRequest({ type, teacherId, subject, preferredTime, converted, regularCredits, usedTrialCount }) {
  const reqType = type === BOOKING_REQUEST_TYPES.REGULAR ? BOOKING_REQUEST_TYPES.REGULAR : BOOKING_REQUEST_TYPES.TRIAL;
  const missing = [];
  if (!teacherId || !String(teacherId).trim()) missing.push('预约老师');
  if (!subject || !String(subject).trim()) missing.push('科目');
  if (!preferredTime || !String(preferredTime).trim()) missing.push('期望时间');
  if (missing.length > 0) {
    return { valid: false, code: 'BOOKING_FIELDS_REQUIRED', reason: `请补充：${missing.join('、')}` };
  }
  if (reqType === BOOKING_REQUEST_TYPES.REGULAR) {
    const gate = evaluateRegularBookingGate({ converted, regularCredits });
    if (!gate.allowed) {
      return { valid: false, code: gate.code, reason: gate.reason };
    }
  } else {
    const trialCheck = evaluateTrialEligibility(usedTrialCount || 0);
    if (!trialCheck.allowed) {
      return { valid: false, code: 'TRIAL_CAP_REACHED', reason: trialCheck.reason };
    }
  }
  return { valid: true, code: 'OK', reason: '', type: reqType };
}

function validateCompensationRequest(payload) {
  const studentId = payload && payload.studentId ? String(payload.studentId).trim() : '';
  const bookingId = payload && payload.bookingId ? String(payload.bookingId).trim() : '';
  const hours = Number(payload && payload.hours);
  const reason = payload && payload.reason ? String(payload.reason).trim() : '';
  const missing = [];
  if (!studentId) missing.push('关联学生');
  if (!reason) missing.push('补课原因');
  if (!Number.isFinite(hours) || hours <= 0) missing.push('申请节数（须大于 0）');
  return {
    valid: missing.length === 0,
    missingFields: missing,
    normalized: { studentId, bookingId, hours: Number.isFinite(hours) ? hours : 0, reason }
  };
}

function validateReceiptConfirmationChoice(caller, payload) {
  if (!caller || caller.role !== ROLES.STUDENT) {
    throw createError('STUDENT_ONLY', '回执确认仅支持学生端操作');
  }
  const choice = payload && payload.choice === RECEIPT_CHOICES.COMPLAINT
    ? RECEIPT_CHOICES.COMPLAINT
    : RECEIPT_CHOICES.NORMAL;
  const bookingId = payload && payload.bookingId ? String(payload.bookingId).trim() : '';
  const receiptId = payload && payload.receiptId ? String(payload.receiptId).trim() : '';
  const teacherId = payload && payload.teacherId ? String(payload.teacherId).trim() : '';
  const issueDescription = payload && payload.issueDescription ? String(payload.issueDescription).trim() : '';

  if (!bookingId) {
    return { valid: false, missingFields: ['具体课程'], choice };
  }
  if (choice === RECEIPT_CHOICES.COMPLAINT) {
    const missing = [];
    if (!teacherId) missing.push('具体老师');
    if (!issueDescription) missing.push('投诉建议内容');
    if (missing.length > 0) {
      return { valid: false, missingFields: missing, choice };
    }
  }
  return {
    valid: true,
    missingFields: [],
    choice,
    normalized: { bookingId, receiptId, teacherId, issueDescription }
  };
}

function validateComplaintInput(caller, payload) {
  if (!caller || caller.role !== ROLES.STUDENT) {
    throw createError('STUDENT_ONLY', '投诉建议仅支持从学生端发起');
  }
  const bookingId = payload && payload.bookingId ? String(payload.bookingId).trim() : '';
  const teacherId = payload && payload.teacherId ? String(payload.teacherId).trim() : '';
  const issueDescription = payload && payload.issueDescription ? String(payload.issueDescription).trim() : '';
  const missing = [];
  if (!bookingId) missing.push('具体课程');
  if (!teacherId) missing.push('具体老师');
  if (!issueDescription) missing.push('具体问题');
  return {
    valid: missing.length === 0,
    missingFields: missing,
    normalized: { bookingId, teacherId, issueDescription }
  };
}

function isValidHttpsUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  return /^https:\/\/[a-zA-Z0-9.-]+(?:\:[0-9]+)?(?:\/[^\s]*)?$/.test(url);
}

function validateTeacherShowcase(profile = {}) {
  const errors = [];
  const videosRaw = Array.isArray(profile.videos) ? profile.videos : [];
  const normalizedVideos = [];

  for (let i = 0; i < videosRaw.length; i += 1) {
    const v = videosRaw[i] || {};
    const url = String(v.url || '').trim();
    const title = String(v.title || '').trim() || `试讲视频 ${i + 1}`;
    if (!url) continue;
    if (!isValidHttpsUrl(url)) {
      errors.push(`第 ${i + 1} 条关联试讲视频链接须以 https:// 开头`);
      continue;
    }
    normalizedVideos.push({
      id: v.id || `vid_${Date.now()}_${i}`,
      title,
      url,
      addedAt: v.addedAt || new Date().toISOString().slice(0, 10)
    });
  }

  const avatar = String(profile.avatar || '').trim();
  const portrait = String(profile.portrait || '').trim();
  if (avatar && !isValidHttpsUrl(avatar) && !avatar.startsWith('cloud://')) {
    errors.push('头像地址格式无效');
  }
  if (portrait && !isValidHttpsUrl(portrait) && !portrait.startsWith('cloud://')) {
    errors.push('形象照地址格式无效');
  }

  const highlights = Array.isArray(profile.highlights)
    ? profile.highlights.map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  const casesRaw = Array.isArray(profile.cases) ? profile.cases : [];
  const cases = casesRaw
    .map((c) => ({
      studentTag: String(c && c.studentTag ? c.studentTag : '').trim(),
      period: String(c && c.period ? c.period : '').trim(),
      outcome: String(c && c.outcome ? c.outcome : '').trim()
    }))
    .filter((c) => c.studentTag || c.outcome);

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      education: String(profile.education || '').trim(),
      experienceSummary: String(profile.experienceSummary || '').trim(),
      teachingStyle: String(profile.teachingStyle || '').trim(),
      highlights,
      cases,
      availableSlots: String(profile.availableSlots || '').trim(),
      avatar,
      portrait,
      videos: normalizedVideos
    }
  };
}

function canTransitionPool(fromPool, toPool) {
  const validPools = Object.values(CLASSIFICATION_POOLS);
  return validPools.includes(fromPool) && validPools.includes(toPool) && fromPool !== toPool;
}

function buildChangeDiff(before = null, after = null) {
  const prev = before && typeof before === 'object' ? before : {};
  const next = after && typeof after === 'object' ? after : {};
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
  const diff = [];
  for (const key of keys) {
    const a = prev[key];
    const b = next[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diff.push({ field: key, before: a === undefined ? null : a, after: b === undefined ? null : b });
    }
  }
  return diff;
}

function formatCsvWithBom(headers = [], rows = []) {
  const escapeCell = (value) => {
    const str = value === undefined || value === null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [];
  lines.push(headers.map(escapeCell).join(','));
  for (const row of rows) {
    lines.push((Array.isArray(row) ? row : []).map(escapeCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

function resolveVideoJumpStrategy(rawUrl, allowlist = VIDEO_PLATFORM_ALLOWLIST) {
  const url = String(rawUrl || '').trim();
  if (!url) {
    return { mode: 'empty', platform: '未知平台', allowDirect: false, sanitizedUrl: '' };
  }
  let host = '';
  try {
    const match = url.match(/^https?:\/\/([^/?#]+)/i);
    host = match ? match[1].toLowerCase() : '';
  } catch (e) {
    host = '';
  }
  const matched = allowlist.find((entry) => entry.domains.some((d) => host === d || host.endsWith(`.${d}`)));
  if (matched && matched.directJumpEnabled) {
    return {
      mode: 'direct_jump',
      platform: matched.name,
      allowDirect: true,
      sanitizedUrl: url
    };
  }
  return {
    mode: 'cover_copy_sheet',
    platform: matched ? matched.name : '外部视频平台',
    allowDirect: false,
    sanitizedUrl: url
  };
}

function checkSensitiveWords(text) {
  const raw = String(text || '');
  const hits = [];
  for (const pattern of SENSITIVE_WORD_PATTERNS) {
    const matches = raw.match(pattern);
    if (matches && matches.length > 0) {
      hits.push(...matches);
    }
  }
  return {
    hasSensitive: hits.length > 0,
    hits: Array.from(new Set(hits))
  };
}

function maskContactInfo(text) {
  let out = String(text || '');
  for (const pattern of SENSITIVE_WORD_PATTERNS) {
    out = out.replace(pattern, '***');
  }
  return out;
}

function sanitizeForClient(doc, targetRole) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = Object.assign({}, doc);
  delete copy._openid;
  if (targetRole === ROLES.STUDENT || targetRole === ROLES.TEACHER) {
    delete copy.referencePrice;
    delete copy.internalPrice;
    delete copy.internalRating;
    delete copy.internalGrade;
    delete copy.internalNote;
    delete copy.internalTier;
    delete copy.appendRecords;
    delete copy.changeSnapshots;
    delete copy.isDeleted;
  }
  return copy;
}

function sanitizeListForClient(list, targetRole) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => sanitizeForClient(item, targetRole));
}

function buildOperationLog({ actor, action, targetType, targetId, dataMode, before = null, after = null, undoable = false, nowMs = Date.now() }) {
  return {
    logId: `log_${nowMs}_${Math.floor(Math.random() * 10000)}`,
    dataMode: dataMode === DATA_MODES.DEMO ? DATA_MODES.DEMO : DATA_MODES.REAL,
    actorId: actor && actor.accountId ? actor.accountId : 'system',
    actorName: actor && actor.name ? actor.name : '系统任务',
    actorRole: actor && actor.role ? actor.role : 'system',
    action: String(action || 'unknown'),
    targetType: String(targetType || 'unknown'),
    targetId: String(targetId || ''),
    beforeSummary: before,
    afterSummary: after,
    changeDiff: buildChangeDiff(before, after),
    undoable: Boolean(undoable),
    undone: false,
    createdAt: nowMs
  };
}

function buildEmptyStatePrompt(type, name = '') {
  if (type === 'avatar') {
    return {
      initial: name ? String(name).trim().charAt(0) : '师',
      tip: '暂无形象照，已显示默认首字头像'
    };
  }
  if (type === 'wecom_qr') {
    return {
      tip: '企微群二维码待上传，请先复制对接暗号联系教务'
    };
  }
  return { tip: '暂无内容' };
}


async function resolveCallerContext(cloud, db, event) {
  if (process.env.QB_ALLOW_TEST_CALLER === '1' && event && event.__testCaller) {
    return event.__testCaller;
  }
  const wxCtx = (cloud && typeof cloud.getWXContext === 'function') ? (cloud.getWXContext() || {}) : {};
  const openid = wxCtx.OPENID || '';
  if (openid && db && typeof db.collection === 'function') {
    try {
      const res = await db.collection('accounts').where({ openidHash: openid, isDeleted: false }).limit(1).get();
      if (res && res.data && res.data.length > 0) {
        const acc = res.data[0];
        return {
          accountId: acc.accountId,
          name: acc.name,
          role: acc.role,
          isRealAdmin: acc.role === ROLES.ADMIN && acc.isRealAdmin === true,
          boundDataMode: acc.dataMode || DATA_MODES.REAL,
          status: acc.status,
          expiresAt: acc.expiresAt
        };
      }
    } catch (e) {
      // fall through to unauthenticated guest
    }
  }
  return {
    accountId: 'guest',
    name: '访客',
    role: ROLES.STUDENT,
    isRealAdmin: false,
    boundDataMode: DATA_MODES.REAL,
    status: 'active',
    expiresAt: null
  };
}

module.exports = {
  APP_VERSION,
  DATA_MODES,
  CLASSIFICATION_POOLS,
  POOL_LABELS,
  ROLES,
  PACKAGE_STATUS,
  BOOKING_STATUS,
  BOOKING_REQUEST_TYPES,
  RECEIPT_CHOICES,
  COMPLAINT_STATUS,
  COMPENSATION_STATUS,
  CONVERSION_STATUS,
  TEACHER_LEVELS,
  DAY_MS,
  HOUR_MS,
  REPLAY_TTL_MS,
  AUTO_CONFIRM_MS,
  AUDIT_AUTO_RELEASE_MS,
  TRIAL_CAP,
  QUOTA_TERMS,
  VIDEO_PLATFORM_ALLOWLIST,
  normalizeDataMode,
  assertRealAdmin,
  assertRole,
  filterActiveRecords,
  filterByDataMode,
  buildDataModeQuery,
  isAccountExpired,
  isAccountLoginAllowed,
  assertCanIssueOrRedeemInvite,
  isInviteCodeValid,
  buildDeactivationEffects,
  calcReplayExpiry,
  isReplayAccessible,
  validateTeacherReceiptInput,
  hasActivePackage,
  applyPackageTopUp,
  undoAppendRecord,
  modifyRemainingLessons,
  evaluateTrialEligibility,
  evaluateRegularBookingGate,
  validateBookingRequest,
  validateCompensationRequest,
  validateReceiptConfirmationChoice,
  validateComplaintInput,
  isValidHttpsUrl,
  validateTeacherShowcase,
  canTransitionPool,
  buildChangeDiff,
  formatCsvWithBom,
  resolveVideoJumpStrategy,
  checkSensitiveWords,
  maskContactInfo,
  sanitizeForClient,
  sanitizeListForClient,
  buildOperationLog,
  buildEmptyStatePrompt,
  resolveCallerContext
};
