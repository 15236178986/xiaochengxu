'use strict';

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function isExplicitRealRecord(row) {
  return Boolean(row && row.isDemo === false && row.dataOrigin === 'real');
}

function isRecordForMode(row, mode, linkedDemo = false) {
  if (mode === 'real') return isExplicitRealRecord(row);
  if (mode === 'demo') {
    if (row && (row.isDemo === false || row.dataOrigin === 'real')) return false;
    return isDemoRecord(row) || linkedDemo;
  }
  throw new Error('invalid data mode: expected real or demo');
}

function normalizePreviewMode(dataMode) {
  if (dataMode === undefined || dataMode === null) return 'real';
  if (dataMode !== 'real' && dataMode !== 'demo') throw new Error('invalid data mode');
  return dataMode;
}

function resolveTeacherPreviewAccess({ adminUser, targetTeacher, targetOwner, dataMode } = {}) {
  const mode = normalizePreviewMode(dataMode);
  if (!adminUser || adminUser.role !== 'admin' || !isExplicitRealRecord(adminUser)) {
    throw new Error('only an authorized real admin may preview');
  }
  if (!targetTeacher || targetTeacher.isAdmin || !targetTeacher._id || !targetTeacher.userId) {
    throw new Error('invalid teacher identity');
  }
  if (!targetOwner || targetOwner.role !== 'teacher' || targetOwner.teacherId !== targetTeacher._id) {
    throw new Error('teacher ownership mismatch');
  }
  if (!isRecordForMode(targetTeacher, mode) || !isRecordForMode(targetOwner, mode)) {
    throw new Error('teacher data mode mismatch');
  }
  return { mode, canWrite: mode === 'demo' };
}

function filterTeacherDataForMode({ teacher, teacherOwner, students = [], packages = [], bookings = [], mode } = {}) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
  const ownerMatches = Boolean(teacherOwner && teacherOwner.role === 'teacher' && teacherOwner.teacherId === (teacher && teacher._id) && isRecordForMode(teacherOwner, mode));
  if (!teacher || !ownerMatches || !isRecordForMode(teacher, mode, mode === 'demo' && isDemoRecord(teacherOwner))) throw new Error('identity does not match data mode');
  const modeStudents = students.filter(row => row && row.role === 'student' && isRecordForMode(row, mode));
  const studentIds = new Set(modeStudents.map(row => row._id));
  const modePackages = packages.filter(row => row && row.teacherId === teacher._id && studentIds.has(row.studentId) && isRecordForMode(row, mode, mode === 'demo'));
  const packageIds = new Set(modePackages.map(row => row._id));
  const modeBookings = bookings.filter(row => {
    if (!row || row.teacherId !== teacher._id || !studentIds.has(row.studentId) || !isRecordForMode(row, mode, mode === 'demo')) return false;
    if (row.packageId) return packageIds.has(row.packageId);
    return row.type !== 'formal';
  });
  return { students: modeStudents, packages: modePackages, bookings: modeBookings };
}

function filterTeacherOperationalData({ students = [], packages = [], bookings = [] } = {}) {
  const operationalStudents = students.filter(row => row && row.role === 'student' && isRecordForMode(row, 'real'));
  const operationalStudentIds = new Set(operationalStudents.map(row => row._id));
  const operationalPackages = packages.filter(row =>
    row && isRecordForMode(row, 'real') && operationalStudentIds.has(row.studentId)
  );
  const operationalPackageIds = new Set(operationalPackages.map(row => row._id));
  const operationalBookings = bookings.filter(row =>
    row &&
    isRecordForMode(row, 'real') &&
    operationalStudentIds.has(row.studentId) &&
    (row.packageId ? operationalPackageIds.has(row.packageId) : row.type !== 'formal')
  );

  return {
    students: operationalStudents,
    packages: operationalPackages,
    bookings: operationalBookings
  };
}

module.exports = { isDemoRecord, isExplicitRealRecord, isRecordForMode, normalizePreviewMode, resolveTeacherPreviewAccess, filterTeacherOperationalData, filterTeacherDataForMode };
