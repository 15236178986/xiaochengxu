const demoMark = require('./demoMark');

function isDemoRecord(row) {
  return demoMark.isDemoRecord(row);
}


function filterOperationalTeachers(teachers = [], users = []) {
  const usersById = new Map((users || []).map(row => [row._id, row]));
  const adminUsers = (users || []).filter(row => row && row.role === 'admin');
  const adminIds = new Set(adminUsers.map(row => row._id));
  const adminTeacherIds = new Set(adminUsers.map(row => row.teacherId).filter(Boolean));
  return (Array.isArray(teachers) ? teachers : []).filter(teacher => {
    if (!teacher || isDemoRecord(teacher) || teacher.isAdmin || !teacher.userId) return false;
    if (adminIds.has(teacher.userId) || adminTeacherIds.has(teacher._id)) return false;
    const owner = usersById.get(teacher.userId);
    return Boolean(owner && !isDemoRecord(owner) && owner.role === 'teacher' && owner.teacherId === teacher._id);
  });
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
  assertOperationalStudent,
  assertOperationalTeacher,
  assertOperationalPackage,
  assertOperationalPackageOwnership,
  filterOperationalTeachers
};
