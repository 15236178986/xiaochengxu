function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function indexById(rows) {
  return new Map((Array.isArray(rows) ? rows : []).filter(Boolean).map(row => [row._id, row]));
}

function hasOperationalTeacher(teacherId, teachersById, usersById) {
  if (!teacherId) return false;
  const teacher = teachersById.get(teacherId);
  if (!teacher || isDemoRecord(teacher) || !teacher.userId) return false;
  const owner = usersById.get(teacher.userId);
  return Boolean(
    owner &&
    !isDemoRecord(owner) &&
    owner.role === 'teacher' &&
    owner.teacherId === teacher._id
  );
}

function filterStudentOperationalPackages(packages, studentId, teachers, teacherUsers) {
  const teachersById = indexById(teachers);
  const usersById = indexById(teacherUsers);
  return (Array.isArray(packages) ? packages : []).filter(pkg =>
    pkg &&
    !isDemoRecord(pkg) &&
    pkg.studentId === studentId &&
    hasOperationalTeacher(pkg.teacherId, teachersById, usersById)
  );
}

function filterStudentOperationalBookings(bookings, studentId, teachers, teacherUsers, packages) {
  const teachersById = indexById(teachers);
  const usersById = indexById(teacherUsers);
  const packagesById = indexById(packages);
  return (Array.isArray(bookings) ? bookings : []).filter(booking => {
    if (!booking || isDemoRecord(booking) || booking.studentId !== studentId) return false;
    if (!hasOperationalTeacher(booking.teacherId, teachersById, usersById)) return false;
    if (!booking.packageId) return booking.type !== 'formal';
    const pkg = packagesById.get(booking.packageId);
    return Boolean(
      pkg &&
      !isDemoRecord(pkg) &&
      pkg.studentId === studentId &&
      pkg.teacherId === booking.teacherId
    );
  });
}

module.exports = {
  filterStudentOperationalPackages,
  filterStudentOperationalBookings
};
