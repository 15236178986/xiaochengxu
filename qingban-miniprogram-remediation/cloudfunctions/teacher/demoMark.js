'use strict';

// 示例数据判定唯一来源。
// 显式真实标记优先，其次显式示例标记，最后按历史种子 ID 识别未标记的旧示例数据。
// 新增/调整种子 ID 时同步更新 demoData.js 的 KNOWN_DEMO_IDS，并运行示例数据测试。

const DEMO_SEED_IDS = {
  users: ['user_admin_demo', 'user_student_001', 'user_student_002', 'user_teacher_001', 'user_teacher_002', 'user_teacher_003'],
  teachers: ['teacher_001', 'teacher_002', 'teacher_003'],
  packages: ['pkg_001', 'pkg_002', '7a5dc1ed6b2f84300097796a3bfa1e8c'],
  bookings: ['bkg_001', 'bkg_002', 'bkg_003'],
  invite_codes: ['code_demo_001', 'code_demo_003'],
  teacher_internal: ['ti_teacher_001', 'ti_teacher_002', 'ti_teacher_003'],
  lesson_log_versions: []
};

const ALL_SEED_IDS = new Set(Object.values(DEMO_SEED_IDS).flat());

function hasExplicitRealMark(row) {
  return Boolean(row) && (row.isDemo === false || row.dataOrigin === 'real');
}

function isDemoByField(row) {
  return Boolean(row) && (row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo');
}

function isDemoRecord(row) {
  if (!row) return false;
  if (hasExplicitRealMark(row)) return false;
  if (isDemoByField(row)) return true;
  return ALL_SEED_IDS.has(row._id || row.id);
}

function demoFlags(row) {
  const demo = isDemoRecord(row);
  return { isDemo: demo, dataOrigin: demo ? 'demo' : 'real' };
}

module.exports = { DEMO_SEED_IDS, isDemoRecord, isDemoByField, hasExplicitRealMark, demoFlags };
