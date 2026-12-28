function isExplicitRealRecord(row) {
  return Boolean(row && row.isDemo === false && row.dataOrigin === 'real');
}

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function assertOperationalStudent(student) {
  if (!student || student.role !== 'student') {
    throw new Error('学生不存在或账号类型不正确');
  }
  if (isDemoRecord(student)) {
    throw new Error('示例学员不可参与真实试课额度或课时包操作');
  }
  return student;
}

function assertOperationalTeacher(teacher, owner) {
  if (!teacher) throw new Error('教师档案不存在');
  if (isDemoRecord(teacher)) throw new Error('示例教师不可参与真实课时包或赠课额度操作');
  if (!teacher.userId || !owner || isDemoRecord(owner) ||
      owner.role !== 'teacher' || owner.teacherId !== teacher._id) {
    throw new Error('教师账号关联不匹配或属于示例数据，已停止操作');
  }
  return teacher;
}

function assertOperationalPackage(pkg) {
  if (!pkg) throw new Error('课时包不存在');
  if (isDemoRecord(pkg)) throw new Error('示例课时包不可执行真实续课操作');
  return pkg;
}

function assertOperationalPackageOwnership(pkg, student, teacher, owner) {
  assertOperationalPackage(pkg);
  assertOperationalStudent(student);
  assertOperationalTeacher(teacher, owner);
  if (pkg.studentId !== student._id || pkg.teacherId !== teacher._id) {
    throw new Error('课时包归属不匹配，已停止操作');
  }
  return pkg;
}

module.exports = {
  isDemoRecord,
  isExplicitRealRecord,
  assertOperationalStudent,
  assertOperationalTeacher,
  assertOperationalPackage,
  assertOperationalPackageOwnership
};
