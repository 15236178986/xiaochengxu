function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function isExplicitRealRecord(row) {
  return Boolean(row && row.isDemo === false && row.dataOrigin === 'real');
}

function isRecordForMode(row, mode) {
  if (mode === 'real') return isExplicitRealRecord(row);
  if (mode === 'demo') return isDemoRecord(row);
  throw new Error('invalid data mode: expected real or demo');
}

function normalizePreviewMode(dataMode) {
  if (dataMode === undefined || dataMode === null) return 'real';
  if (dataMode !== 'real' && dataMode !== 'demo') throw new Error('invalid data mode');
  return dataMode;
}

function resolveStudentPreviewAccess({ adminUser, targetStudent, dataMode } = {}) {
  const mode = normalizePreviewMode(dataMode);
  if (!adminUser || adminUser.role !== 'admin' || !isExplicitRealRecord(adminUser)) {
    throw new Error('only an authorized real admin may preview');
  }
  if (!targetStudent || targetStudent.role !== 'student') throw new Error('invalid student identity');
  if (!isRecordForMode(targetStudent, mode)) throw new Error('student data mode mismatch');
  return { mode, canWrite: mode === 'demo' };
}

function filterStudentDataForMode({ student, packages = [], bookings = [], teachers = [], teacherUsers = [], mode } = {}) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
  if (!student || student.role !== 'student' || !isRecordForMode(student, mode)) throw new Error('identity does not match data mode');
  const teachersById = indexById(teachers);
  const usersById = indexById(teacherUsers);
  const hasTeacherInMode = teacherId => {
    const teacher = teachersById.get(teacherId);
    if (!teacher || !teacher.userId) return false;
    const owner = usersById.get(teacher.userId);
    return Boolean(owner && owner.role === 'teacher' && owner.teacherId === teacher._id && isRecordForMode(teacher, mode) && isRecordForMode(owner, mode));
  };
  const modePackages = packages.filter(pkg => pkg && pkg.status !== 'deleted' && pkg.studentId === student._id && hasTeacherInMode(pkg.teacherId) && isRecordForMode(pkg, mode));
  const packageIds = new Set(modePackages.map(pkg => pkg._id));
  const modeBookings = bookings.filter(booking => {
    if (!booking || booking.studentId !== student._id || !hasTeacherInMode(booking.teacherId) || !isRecordForMode(booking, mode)) return false;
    if (booking.packageId) return packageIds.has(booking.packageId);
    return booking.type !== 'formal';
  });
  return { packages: modePackages, bookings: modeBookings };
}

function accountCanReceiveBookings(owner,nowMs=Date.now()){
  if(!owner||['disabled','expired','deleted'].includes(owner.status))return false;
  if(!owner.validUntil)return true;
  const raw=String(owner.validUntil).trim();
  const expiry=Date.parse(/^\\d{4}-\\d{2}-\\d{2}$/.test(raw)?raw+'T23:59:59.999+08:00':raw);
  return Number.isFinite(expiry)&&expiry>nowMs;
}
function filterPublicTeachersForMode(teachers, users, mode, nowMs=Date.now()) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
  const usersById = indexById(users);
  return (Array.isArray(teachers) ? teachers : []).filter(teacher => {
    if (!teacher || teacher.isAdmin || teacher.status === 'deleted' || teacher.status === 'voided' || teacher.status === 'off' || teacher.isListed === false || !teacher.userId) return false;
    const owner = usersById.get(teacher.userId);
    return Boolean(
      owner &&
      owner.role === 'teacher' &&
      owner.teacherId === teacher._id &&
      isRecordForMode(teacher, mode) &&
      isRecordForMode(owner, mode) &&
      accountCanReceiveBookings(owner,nowMs)
    );
  });
}

function indexById(rows) {
  return new Map((Array.isArray(rows) ? rows : []).filter(Boolean).map(row => [row._id, row]));
}

function hasOperationalTeacher(teacherId, teachersById, usersById) {
  if (!teacherId) return false;
  const teacher = teachersById.get(teacherId);
  if (!teacher || !isRecordForMode(teacher, 'real') || !teacher.userId) return false;
  const owner = usersById.get(teacher.userId);
  return Boolean(
    owner &&
    isRecordForMode(owner, 'real') &&
    owner.role === 'teacher' &&
    owner.teacherId === teacher._id
  );
}

function filterStudentOperationalPackages(packages, studentId, teachers, teacherUsers) {
  const teachersById = indexById(teachers);
  const usersById = indexById(teacherUsers);
  return (Array.isArray(packages) ? packages : []).filter(pkg =>
    pkg &&
    pkg.status !== 'deleted' &&
    isRecordForMode(pkg, 'real') &&
    pkg.studentId === studentId &&
    hasOperationalTeacher(pkg.teacherId, teachersById, usersById)
  );
}

function filterStudentOperationalBookings(bookings, studentId, teachers, teacherUsers, packages) {
  const teachersById = indexById(teachers);
  const usersById = indexById(teacherUsers);
  const packagesById = indexById((Array.isArray(packages) ? packages : []).filter(pkg => pkg && pkg.status !== 'deleted'));
  return (Array.isArray(bookings) ? bookings : []).filter(booking => {
    if (!booking || !isRecordForMode(booking, 'real') || booking.studentId !== studentId) return false;
    if (!hasOperationalTeacher(booking.teacherId, teachersById, usersById)) return false;
    if (!booking.packageId) return booking.type !== 'formal';
    const pkg = packagesById.get(booking.packageId);
    return Boolean(
      pkg &&
      isRecordForMode(pkg, 'real') &&
      pkg.studentId === studentId &&
      pkg.teacherId === booking.teacherId
    );
  });
}

module.exports = {
  filterStudentOperationalPackages,
  filterStudentOperationalBookings,
  isDemoRecord,
  isExplicitRealRecord,
  isRecordForMode,
  filterStudentDataForMode,
  filterPublicTeachersForMode,
  accountCanReceiveBookings,
  normalizePreviewMode,
  resolveStudentPreviewAccess
};
