const demoData = require('./demoData');

function assertTeacherModeOwnership(records, mode) {
  const { teacher, owner } = records || {};
  if (!teacher || !demoData.belongsToMode(teacher, mode)) {
    throw new Error('教师不存在或不属于当前数据模式，已拒绝操作');
  }
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id ||
      !demoData.belongsToMode(owner, mode)) {
    throw new Error('教师账号关联不匹配或不属于当前数据模式，已拒绝操作');
  }
  if (teacher.userId !== owner._id) throw new Error('教师与账号归属不匹配，已拒绝操作');
  return teacher;
}

module.exports = { assertTeacherModeOwnership };
