'use strict';

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function isExplicitRealRecord(row) {
  return Boolean(row && row.isDemo === false && row.dataOrigin === 'real');
}

function hasExplicitRealMarker(row) {
  return Boolean(row && (row.isDemo === false || row.dataOrigin === 'real'));
}

function belongsToMode(row, mode, linkedDemo = false) {
  if (mode === 'real') return isExplicitRealRecord(row);
  if (mode === 'demo') {
    if (hasExplicitRealMarker(row)) return false;
    return isDemoRecord(row) || linkedDemo;
  }
  return false;
}

function resolveRecordMode(row) {
  if (isExplicitRealRecord(row)) return 'real';
  if (isDemoRecord(row)) return 'demo';
  return null;
}

function filterAutoConfirmCandidates(bookings, { users = [], teachers = [], packages = [] } = {}) {
  const usersById = new Map(users.filter(Boolean).map(row => [row._id, row]));
  const teachersById = new Map(teachers.filter(Boolean).map(row => [row._id, row]));
  const packagesById = new Map(packages.filter(Boolean).map(row => [row._id, row]));
  const result = { real: [], demo: [] };

  for (const booking of Array.isArray(bookings) ? bookings : []) {
    const mode = resolveRecordMode(booking);
    if (!mode || !booking.studentId || !booking.teacherId) continue;

    const student = usersById.get(booking.studentId);
    if (!student || student.role !== 'student' || !belongsToMode(student, mode)) continue;

    const teacher = teachersById.get(booking.teacherId);
    if (!teacher || !teacher.userId) continue;
    const owner = usersById.get(teacher.userId);
    if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || !belongsToMode(owner, mode)) continue;
    const linkedDemoTeacher = mode === 'demo' && isDemoRecord(owner);
    if (!belongsToMode(teacher, mode, linkedDemoTeacher)) continue;

    if (booking.packageId) {
      const pkg = packagesById.get(booking.packageId);
      if (!pkg || pkg.studentId !== booking.studentId || pkg.teacherId !== booking.teacherId ||
          !belongsToMode(pkg, mode, mode === 'demo')) continue;
    } else if (booking.type === 'formal') {
      continue;
    }

    result[mode].push(booking);
  }

  return result;
}

module.exports = {
  isDemoRecord,
  isExplicitRealRecord,
  belongsToMode,
  resolveRecordMode,
  filterAutoConfirmCandidates
};
