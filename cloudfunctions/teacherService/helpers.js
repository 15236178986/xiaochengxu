'use strict';

/**
 * 青伴课堂管理小程序1.0 — 公共校验与业务规则 helper
 * 版本：1.0.0
 * 安全原则：
 * - 不包含任何密钥、PAT 或真实 _openid 值
 * - 严格隔离 dataMode（demo / real）
 * - 仅真实管理员可切换视角及数据模式
 */

const APP_VERSION = '1.0.0';

const DATA_MODES = Object.freeze({
  DEMO: 'demo',
  REAL: 'real'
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
  RECEIPT_PENDING: 'receipt_pending',
  RECEIPT_SENT: 'receipt_sent',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  FROZEN: 'frozen'
});

const COMPLAINT_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  RESOLVED: 'resolved'
});

const TEACHER_LEVELS = Object.freeze(['A', 'B', 'C', 'D']);

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const REPLAY_TTL_MS = 7 * DAY_MS; // 7 天回放有效期：回执确认发送时间 + 7 天
const AUTO_CONFIRM_MS = 48 * HOUR_MS; // 48 小时家长超时自动确认消课
const AUDIT_AUTO_RELEASE_MS = 24 * HOUR_MS; // 24 小时审核超时自动放行
const TRIAL_CAP = 6; // 试听累计上限 6 次

/**
 * 统一额度术语（个人主体小程序硬约束：零价格露出）
 */
const QUOTA_TERMS = Object.freeze({
  TRIAL: '试课额度',
  COMPENSATION: '补偿试课额度',
  REGULAR: '正课课时'
});

/**
 * 外链直跳平台配置白名单
 * 腾讯会议回放直跳为第一优先级（P1），若核验不支持直跳或平台受限，默认兜底走「16:9 精致封面卡片 + 底部弹窗一键复制链接与提取码」（P2）
 */
const VIDEO_PLATFORM_ALLOWLIST = Object.freeze([
  {
    id: 'tencent_meeting',
    name: '腾讯会议回放',
    domains: ['meeting.tencent.com', 'voovmeeting.com'],
    priority: 1,
    directJumpEnabled: true, // 真机核验开关；不支持时改为 false 自动降级为 P2 兜底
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
  /1[3-9]\d{9}/g, // 手机号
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

/**
 * 严格规范 dataMode：普通老师/学生禁止通过前端参数切换或覆盖 dataMode
 */
function normalizeDataMode(requestedMode, caller) {
  const isRealAdmin = Boolean(caller && caller.isRealAdmin === true && caller.role === ROLES.ADMIN);
  if (!isRealAdmin) {
    // 非真实管理员一律强制使用其账号绑定的真实模式（默认 real）
    return caller && caller.boundDataMode === DATA_MODES.DEMO ? DATA_MODES.DEMO : DATA_MODES.REAL;
  }
  if (requestedMode === DATA_MODES.DEMO || requestedMode === DATA_MODES.REAL) {
    return requestedMode;
  }
  return DATA_MODES.DEMO;
}

function assertRealAdmin(caller) {
  if (!caller || caller.role !== ROLES.ADMIN || caller.isRealAdmin !== true || !isAccountLoginAllowed(caller)) {
    throw createError('FORBIDDEN', '仅真实管理员可执行此操作');
  }
}

function assertRole(caller, allowedRoles) {
  if (!caller || !allowedRoles.includes(caller.role) || !isAccountLoginAllowed(caller)) {
    throw createError('FORBIDDEN', '当前账号无权执行此操作');
  }
}

/**
 * 软删除过滤（删除定位为「误操作的后悔键」）
 */
function filterActiveRecords(records) {
  if (!Array.isArray(records)) return [];
  return records.filter((item) => item && item.isDeleted !== true);
}

/**
 * 严格按 dataMode 过滤记录，禁止跨模式关联或推断
 */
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

/**
 * 账号有效期检查：管理员账号豁免有效期限制（防自锁）
 */
function isAccountExpired(account, nowMs = Date.now()) {
  if (!account) return true;
  if (account.role === ROLES.ADMIN) return false; // 管理员永久豁免
  if (!account.expiresAt) return false;
  const expiryMs = typeof account.expiresAt === 'number' ? account.expiresAt : Date.parse(account.expiresAt);
  if (Number.isNaN(expiryMs)) return false;
  return nowMs > expiryMs;
}

function isAccountLoginAllowed(account, nowMs = Date.now()) {
  if (!account || account.isDeleted === true) return false;
  if (![ROLES.ADMIN, ROLES.TEACHER, ROLES.STUDENT].includes(account.role)) return false;
  if (account.role === ROLES.ADMIN) return account.status !== 'disabled';
  if (account.status === 'disabled' || account.status === 'expired') return false;
  if (isAccountExpired(account, nowMs)) return false;
  return true;
}

/**
 * 邀请码防自锁校验：禁止管理员给自己发放/核销覆盖身份的邀请码
 */
function assertCanIssueOrRedeemInvite({ actor, targetAccountId, targetRole, action = 'issue' }) {
  if (actor && actor.role !== 'guest' && !isAccountLoginAllowed(actor)) {
    throw createError('ACCOUNT_DISABLED', '当前账号已停用或到期');
  }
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

/**
 * 账号到期/停用后的在途业务联动：
 * - 剩余课时全部冻结
 * - 未完课的已预约课程全部取消
 * - 已上完的课程正常走完流程（包括 48 小时自动确认消课照常执行）
 */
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
    if (b.status === BOOKING_STATUS.COMPLETED || b.status === BOOKING_STATUS.CANCELLED) {
      continue;
    }
    if (isFinished) {
      // 已上完的课程正常走完流程（含 48 小时自动确认消课）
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

/**
 * 7 天回放有效期计算：统一锚点 = 回执确认发送时间 + 7 天
 */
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
    return { accessible: false, reason: '回放权限已过期（自回执确认发送起 7 天）', expiresAt };
  }
  return { accessible: true, reason: '', expiresAt };
}

/**
 * 老师回执全部必填校验
 */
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

/**
 * 课时包防重复新建校验：同一 (studentId, teacherId, subject) 禁止第二个 active 课时包
 */
function hasActivePackage(packages, studentId, teacherId, subject, dataMode) {
  return filterByDataMode(packages, dataMode).some(
    (p) =>
      p.studentId === studentId &&
      p.teacherId === teacherId &&
      p.subject === subject &&
      p.status === PACKAGE_STATUS.ACTIVE
  );
}

/**
 * 课时包追加录（管理端展示完整追加记录；学生/老师端只显示总课时数）
 */
function applyPackageTopUp(pkg, deltaLessons, operatorName, note = '', nowMs = Date.now()) {
  const delta = Number(deltaLessons);
  if (!pkg || pkg.status !== PACKAGE_STATUS.ACTIVE) {
    throw createError('PACKAGE_NOT_ACTIVE', '仅进行中的课时包支持追加课时');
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
    createdAt: nowMs
  };
  return Object.assign({}, pkg, {
    initialLessons, // 只读原始合同数快照
    totalLessons: nextTotal,
    remainingLessons: nextRemaining,
    appendRecords: [...(Array.isArray(pkg.appendRecords) ? pkg.appendRecords : []), record],
    updatedAt: nowMs
  });
}

/**
 * 修改剩余课时：总课时按变化量同步调整，保留只读原始合同数 initialLessons 快照
 */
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
    snapshotId: `snap_${nowMs}_${Math.floor(Math.random() * 10000)}`,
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

/**
 * 试听阶梯限次校验（累计上限 6 次，内部参考口径不对外展示）
 */
function evaluateTrialEligibility(usedTrialCount) {
  const count = Number(usedTrialCount || 0);
  if (count >= TRIAL_CAP) {
    return { allowed: false, nextIndex: count + 1, reason: '已达累计 6 次试课上限', internalTier: 'capped' };
  }
  const nextIndex = count + 1;
  const internalTier = nextIndex === 1 ? 'tier_1_free' : nextIndex <= 3 ? 'tier_2_3' : 'tier_4_6';
  return { allowed: true, nextIndex, reason: '', internalTier };
}

/**
 * 独立投诉登记表校验：仅学生端可发起，强制绑定三要素
 */
function validateComplaintInput(caller, payload) {
  if (!caller || caller.role !== ROLES.STUDENT) {
    throw createError('STUDENT_ONLY', '投诉仅支持从学生端发起');
  }
  const bookingId = payload && payload.bookingId ? String(payload.bookingId).trim() : '';
  const teacherId = payload && payload.teacherId ? String(payload.teacherId).trim() : '';
  const issueDescription = payload && payload.issueDescription ? String(payload.issueDescription).trim() : '';
  const missing = [];
  if (!bookingId) missing.push('具体课程（约课记录）');
  if (!teacherId) missing.push('具体老师（约课老师）');
  if (!issueDescription) missing.push('具体问题（矛盾问题）');
  return {
    valid: missing.length === 0,
    missingFields: missing,
    normalized: { bookingId, teacherId, issueDescription }
  };
}

/**
 * 外链跳转策略解析：腾讯会议回放直跳优先（P1），受限时走 16:9 封面卡片 + 底部复制弹窗（P2）
 */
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

/**
 * 敏感词与联系方式脱敏校验
 */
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

/**
 * 统一对外响应脱敏：剔除内部参考价、内部评级、追加记录明细及敏感字段
 */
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
    delete copy.appendRecords; // 学生端与老师端只显示总课时数，不展示追加记录明细
    delete copy.changeSnapshots;
    delete copy.isDeleted;
  }
  return copy;
}

function sanitizeListForClient(list, targetRole) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => sanitizeForClient(item, targetRole));
}

/**
 * 统一操作日志构建（独立操作记录总览不含「原因备注」列）
 */
function buildOperationLog({ actor, action, targetType, targetId, dataMode, before = null, after = null, nowMs = Date.now() }) {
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
    createdAt: nowMs
  };
}

/**
 * 空态提示文案（企微二维码 / 形象照）
 */
function buildEmptyStatePrompt(type, name = '') {
  if (type === 'avatar') {
    return {
      initial: name ? String(name).trim().charAt(0) : '师',
      tip: '暂无形象照，已显示默认首字头像'
    };
  }
  if (type === 'wecom_qr') {
    return {
      tip: '企微 3 人群二维码待上传，请先复制对接暗号联系教务'
    };
  }
  return { tip: '暂无内容' };
}

async function resolveCallerContext(cloud, db, event = {}) {
  if (process.env.NODE_ENV === 'test' && event && event.__testCaller) {
    return event.__testCaller;
  }

  let openid = '';
  try {
    const context = cloud.getWXContext();
    openid = context && context.OPENID ? String(context.OPENID) : '';
  } catch (err) {
    openid = '';
  }

  const guest = {
    accountId: 'guest',
    name: '访客',
    role: 'guest',
    isRealAdmin: false,
    boundDataMode: DATA_MODES.REAL,
    status: 'guest',
    expiresAt: null
  };
  if (!openid) return guest;

  const result = await db.collection('accounts')
    .where({ openidHash: openid, isDeleted: false })
    .limit(1)
    .get();
  if (!result.data || result.data.length === 0) return guest;

  const account = result.data[0];
  const isRealAdmin = account.role === ROLES.ADMIN && account.isRealAdmin === true;
  if (isRealAdmin && !isAccountLoginAllowed(account)) {
    return Object.assign({}, account, { isRealAdmin: true, operatorIsRealAdmin: true });
  }

  const requestedView = event.viewRole;
  if (isRealAdmin && (requestedView === ROLES.TEACHER || requestedView === ROLES.STUDENT)) {
    const requestedMode = event.dataMode === DATA_MODES.REAL ? DATA_MODES.REAL : DATA_MODES.DEMO;
    const previewResult = await db.collection('accounts')
      .where({
        role: requestedView,
        dataMode: requestedMode,
        status: 'active',
        isDeleted: false
      })
      .limit(1)
      .get();
    if (!previewResult.data || previewResult.data.length === 0) {
      throw createError('PREVIEW_ACCOUNT_NOT_FOUND', '当前数据模式没有可用于预览的' + (requestedView === ROLES.TEACHER ? '教师' : '学生') + '账号');
    }
    const previewAccount = previewResult.data[0];
    if (!isAccountLoginAllowed(previewAccount)) {
      throw createError('PREVIEW_ACCOUNT_DISABLED', '当前预览账号不可用');
    }
    return {
      accountId: previewAccount.accountId,
      name: previewAccount.name,
      role: previewAccount.role,
      isRealAdmin: false,
      operatorIsRealAdmin: true,
      isAdminPreview: true,
      realAdminAccountId: account.accountId,
      boundDataMode: requestedMode,
      status: previewAccount.status,
      expiresAt: previewAccount.expiresAt || null
    };
  }

  return {
    accountId: account.accountId,
    name: account.name,
    role: account.role,
    isRealAdmin,
    operatorIsRealAdmin: isRealAdmin,
    boundDataMode: account.dataMode || DATA_MODES.REAL,
    status: account.status,
    expiresAt: account.expiresAt || null
  };
}

module.exports = {
  resolveCallerContext,
  APP_VERSION,
  DATA_MODES,
  ROLES,
  PACKAGE_STATUS,
  BOOKING_STATUS,
  COMPLAINT_STATUS,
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
  modifyRemainingLessons,
  evaluateTrialEligibility,
  validateComplaintInput,
  resolveVideoJumpStrategy,
  checkSensitiveWords,
  maskContactInfo,
  sanitizeForClient,
  sanitizeListForClient,
  buildOperationLog,
  buildEmptyStatePrompt
};
