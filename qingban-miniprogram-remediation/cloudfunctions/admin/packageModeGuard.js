const demoData = require('./demoData');

function assertPackageModeOwnership(records, mode) {
  const { pkg, student, teacher, owner } = records || {};
  const belongs = row => Boolean(row && demoData.belongsToMode(row, mode));
  if (!belongs(pkg)) throw new Error('课时包不存在或不属于当前数据模式，已拒绝操作');
  if (!student || student.role !== 'student' || !belongs(student)) {
    throw new Error('课时包关联学员不存在或不属于当前数据模式，已拒绝操作');
  }
  if (!teacher || !teacher.userId || !belongs(teacher)) {
    throw new Error('课时包关联教师不存在或不属于当前数据模式，已拒绝操作');
  }
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || !belongs(owner)) {
    throw new Error('教师账号关联不匹配或不属于当前数据模式，已拒绝操作');
  }
  if (pkg.studentId !== student._id || pkg.teacherId !== teacher._id) {
    throw new Error('课时包归属不匹配，已拒绝操作');
  }
  return pkg;
}

module.exports = { assertPackageModeOwnership };
