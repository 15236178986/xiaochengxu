'use strict';

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function filterTeacherOperationalData({ students = [], packages = [], bookings = [] } = {}) {
  const demoStudentIds = new Set(students.filter(isDemoRecord).map(row => row._id));
  const operationalStudents = students.filter(row => !isDemoRecord(row));
  const operationalPackages = packages.filter(row =>
    !isDemoRecord(row) && !demoStudentIds.has(row.studentId)
  );
  const demoPackageIds = new Set(
    packages.filter(row => isDemoRecord(row) || demoStudentIds.has(row.studentId)).map(row => row._id)
  );
  const operationalBookings = bookings.filter(row =>
    !isDemoRecord(row) &&
    !demoStudentIds.has(row.studentId) &&
    !demoPackageIds.has(row.packageId)
  );

  return {
    students: operationalStudents,
    packages: operationalPackages,
    bookings: operationalBookings
  };
}

module.exports = { isDemoRecord, filterTeacherOperationalData };
