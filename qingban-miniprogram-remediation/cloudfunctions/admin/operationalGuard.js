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
  if (!isExplicitRealRecord(student)) {
    throw new Error('学员未明确归属真实数据（isDemo=false 且 dataOrigin=real），已停止操作');
  }
  return student;
}

function assertOperationalTeacher(teacher, owner) {
  if (!teacher) throw new Error('教师档案不存在');
  if (!isExplicitRealRecord(teacher)) throw new Error('教师档案未明确归属真实数据（isDemo=false 且 dataOrigin=real），已停止操作');
  if (!teacher.userId || !owner || !isExplicitRealRecord(owner) ||
      owner.role !== 'teacher' || owner.teacherId !== teacher._id) {
    throw new Error('教师账号关联不匹配或未明确归属真实数据，已停止操作');
  }
  return teacher;
}

function assertOperationalTeacherInternal(record, teacherId) {
  if (!record || !isExplicitRealRecord(record) || record.teacherId !== teacherId) {
    throw new Error('教师内部资料不存在、未明确归属真实数据或教师关联不匹配，已停止操作');
  }
  return record;
}

function assertOperationalPackage(pkg) {
  if (!pkg) throw new Error('课时包不存在');
  if (!isExplicitRealRecord(pkg)) throw new Error('课时包未明确归属真实数据（isDemo=false 且 dataOrigin=real），已停止操作');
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


function assertOperationalBookingMode(records, mode) {
  if (mode !== 'real' && mode !== 'demo') {
    throw new Error('invalid data mode: expected real or demo');
  }
  const { booking, student, teacher, teacherOwner, pkg } = records || {};
  const assertMode = (record, label, linkedDemo = false) => {
    const hasRealMarker = Boolean(record && (record.isDemo === false || record.dataOrigin === 'real'));
    const matches = mode === 'real'
      ? isExplicitRealRecord(record)
      : !hasRealMarker && (isDemoRecord(record) || linkedDemo);
    if (!matches) throw new Error(label + ' does not belong to selected data mode');
  };

  if (!booking) throw new Error('booking does not belong to selected data mode');
  assertMode(booking, 'booking', mode === 'demo');
  if (!booking.studentId || !booking.teacherId) throw new Error('booking is missing student or teacher relationship');

  if (!student || student._id !== booking.studentId || student.role !== 'student') {
    throw new Error('student relationship is invalid');
  }
  assertMode(student, 'student');

  if (!teacher || teacher._id !== booking.teacherId || !teacher.userId) {
    throw new Error('teacher relationship is invalid');
  }
  if (!teacherOwner || teacherOwner._id !== teacher.userId ||
      teacherOwner.role !== 'teacher' || teacherOwner.teacherId !== teacher._id) {
    throw new Error('teacher owner relationship is invalid');
  }
  assertMode(teacherOwner, 'teacher owner');
  assertMode(teacher, 'teacher', mode === 'demo' && isDemoRecord(teacherOwner));

  if (booking.packageId) {
    if (!pkg || pkg._id !== booking.packageId ||
        pkg.studentId !== booking.studentId || pkg.teacherId !== booking.teacherId) {
      throw new Error('package ownership does not match booking');
    }
    assertMode(pkg, 'package', mode === 'demo');
  } else if (booking.type === 'formal') {
    throw new Error('formal booking requires a package');
  }

  return booking;
}

module.exports = {
  isDemoRecord,
  assertOperationalBookingMode,
  isExplicitRealRecord,
  assertOperationalStudent,
  assertOperationalTeacher,
  assertOperationalTeacherInternal,
  assertOperationalPackage,
  assertOperationalPackageOwnership
};
