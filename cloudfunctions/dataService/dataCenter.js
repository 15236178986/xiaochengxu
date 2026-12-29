'use strict';

const COURSE_STATUSES = new Set([
  'confirmed',
  'receipt_pending',
  'receipt_sent',
  'pending_review',
  'revision_required',
  'pending_parent_confirm',
  'pending_confirm',
  'completed',
  'reversed',
  'recalled',
  'voided',
  'no_show'
]);

const CATEGORIES = Object.freeze({
  studentOrders: { subjectField: 'studentId', coursesOnly: false },
  teacherOrders: { subjectField: 'teacherId', coursesOnly: false },
  studentCourses: { subjectField: 'studentId', coursesOnly: true },
  teacherCourses: { subjectField: 'teacherId', coursesOnly: true }
});

function filterRecordsForMode(records, dataMode = 'real') {
  if (dataMode !== 'real' && dataMode !== 'demo') throw new Error('无效的数据模式');
  if (!Array.isArray(records)) return [];
  return records.filter(row => row && row.dataMode === dataMode && row.isDeleted !== true);
}

function filterRealRecords(records) {
  return filterRecordsForMode(records, 'real');
}

function isCourseRecord(booking) {
  if (!booking || booking.isDeleted === true) return false;
  if (COURSE_STATUSES.has(booking.status)) return true;
  return booking.classFinished === true || Boolean(booking.lessonLog) ||
    Number(booking.lessonLogVersion || 0) > 0;
}

function buildIndexes({ students = [], teachers = [], packages = [], receipts = [], operationHistory = [] } = {}) {
  const byKey = (rows, key) => new Map(rows.map(row => [row[key], row]));
  const receiptByBooking = new Map();
  for (const receipt of receipts) {
    if (!receipt || !receipt.bookingId) continue;
    const current = receiptByBooking.get(receipt.bookingId) || [];
    current.push(receipt);
    receiptByBooking.set(receipt.bookingId, current);
  }
  const historyByTarget = new Map();
  for (const entry of operationHistory) {
    if (!entry || !entry.targetId) continue;
    const current = historyByTarget.get(entry.targetId) || [];
    current.push(entry);
    historyByTarget.set(entry.targetId, current);
  }
  return {
    studentById: byKey(students, 'studentId'),
    teacherById: byKey(teachers, 'teacherId'),
    packageById: byKey(packages, 'packageId'),
    receiptByBooking,
    historyByTarget
  };
}

function matchesQuery(row, query) {
  const needle = String(query || '').trim().toLocaleLowerCase();
  if (!needle) return true;
  const values = [
    row.bookingId, row.studentId, row.studentName, row.teacherId, row.teacherName,
    row.subject, row.quotaType, row.status, row.packageId, row.receiptId
  ];
  return values.some(value => String(value || '').toLocaleLowerCase().includes(needle));
}

function buildDataCenterRows({
  category,
  bookings = [],
  students = [],
  teachers = [],
  packages = [],
  receipts = [],
  operationHistory = [],
  query = '',
  page = 1,
  pageSize = 20
} = {}) {
  const config = CATEGORIES[category];
  if (!config) throw new Error('不支持的数据中心分类');

  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safePageSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize) || 20)));
  const realStudents = filterRealRecords(students);
  const realTeachers = filterRealRecords(teachers);
  const realPackages = filterRealRecords(packages);
  const realReceipts = filterRealRecords(receipts);
  const realHistory = filterRealRecords(operationHistory);
  const indexes = buildIndexes({
    students: realStudents,
    teachers: realTeachers,
    packages: realPackages,
    receipts: realReceipts,
    operationHistory: realHistory
  });

  const subjectRows = filterRealRecords(bookings)
    .filter(booking => Boolean(booking[config.subjectField]))
    .filter(booking => !config.coursesOnly || isCourseRecord(booking))
    .map(booking => {
      const student = indexes.studentById.get(booking.studentId) || {};
      const teacher = indexes.teacherById.get(booking.teacherId) || {};
      const pkg = indexes.packageById.get(booking.packageId) || {};
      const receiptsForBooking = indexes.receiptByBooking.get(booking.bookingId) || [];
      const receipt = receiptsForBooking.find(item => item.receiptId === booking.receiptId) ||
        receiptsForBooking[receiptsForBooking.length - 1] || null;
      const history = (indexes.historyByTarget.get(booking.bookingId) || [])
        .filter(item => !item.targetType || /booking|course/i.test(String(item.targetType)));
      return {
        bookingId: booking.bookingId,
        studentId: booking.studentId || '',
        studentName: booking.studentName || student.name || '',
        studentGrade: student.gradeLevel || student.grade || '',
        teacherId: booking.teacherId || '',
        teacherName: booking.teacherName || teacher.name || '',
        subject: booking.subject || '',
        quotaType: booking.quotaType || booking.type || '',
        status: booking.status || '',
        scheduledAt: booking.scheduledAt || null,
        createdAt: booking.createdAt || null,
        completedAt: booking.completedAt || booking.consumedAt || booking.confirmedAt || null,
        receiptConfirmedSentAt: booking.receiptConfirmedSentAt || null,
        packageId: booking.packageId || '',
        packageStatus: pkg.status || '',
        packageTotalLessons: Number(pkg.totalLessons || 0),
        packageRemainingLessons: Number(pkg.remainingLessons || 0),
        receiptId: receipt ? receipt.receiptId || '' : booking.receiptId || '',
        receipt: receipt ? {
          receiptId: receipt.receiptId || '',
          status: receipt.status || '',
          replayUrl: receipt.replayUrl || '',
          replayExtractCode: receipt.replayExtractCode || '',
          classInfo: receipt.classInfo || '',
          classDate: receipt.classDate || '',
          durationMinutes: Number(receipt.durationMinutes || 0),
          classFeedback: receipt.classFeedback || '',
          studentPerformance: receipt.studentPerformance || '',
          homework: receipt.homework || '',
          confirmedSentAt: receipt.confirmedSentAt || null,
          replayExpiresAt: receipt.replayExpiresAt || null
        } : null,
        operationHistory: history,
        operationCount: history.length,
        isCourse: isCourseRecord(booking)
      };
    })
    .filter(row => matchesQuery(row, query));

  const total = subjectRows.length;
  const offset = (safePage - 1) * safePageSize;
  return {
    category,
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
    rows: subjectRows.slice(offset, offset + safePageSize)
  };
}

function buildDataCenterSummary({
  dataMode = 'real',
  bookings = [],
  students = [],
  teachers = [],
  packages = [],
  receipts = [],
  operationHistory = [],
  complaints = []
} = {}) {
  const realBookings = filterRecordsForMode(bookings, dataMode);
  const realStudents = filterRecordsForMode(students, dataMode);
  const realTeachers = filterRecordsForMode(teachers, dataMode);
  const realPackages = filterRecordsForMode(packages, dataMode);
  const realReceipts = filterRecordsForMode(receipts, dataMode);
  const realHistory = filterRecordsForMode(operationHistory, dataMode);
  const realComplaints = filterRecordsForMode(complaints, dataMode);
  const studentOrders = realBookings.filter(row => Boolean(row.studentId));
  const teacherOrders = realBookings.filter(row => Boolean(row.teacherId));
  const studentCourses = studentOrders.filter(isCourseRecord);
  const teacherCourses = teacherOrders.filter(isCourseRecord);
  const uniqueOrders = new Set(realBookings.map(row => row.bookingId).filter(Boolean));
  const uniqueCourses = new Set(realBookings.filter(isCourseRecord).map(row => row.bookingId).filter(Boolean));
  const categoryRowCountSum = studentOrders.length + teacherOrders.length +
    studentCourses.length + teacherCourses.length;

  return {
    studentCount: realStudents.length,
    teacherCount: realTeachers.length,
    uniqueOrders: uniqueOrders.size,
    uniqueCourses: uniqueCourses.size,
    uniqueRecordsAcrossFourCategories: new Set([
      ...studentOrders.map(row => row.bookingId),
      ...teacherOrders.map(row => row.bookingId),
      ...studentCourses.map(row => row.bookingId),
      ...teacherCourses.map(row => row.bookingId)
    ].filter(Boolean)).size,
    categoryRowCountSum,
    packageCount: realPackages.length,
    operationHistoryCount: realHistory.length,
    receiptCount: realReceipts.length,
    complaintCount: realComplaints.length,
    pendingComplaintCount: realComplaints.filter(row => row.status === 'pending').length
  };
}


const TRIAL_TAGS = new Set(['trial', 'comp_trial']);
const GIFT_TAGS = new Set(['teacher_gift', 'management_gift', 'gift']);
const COMPENSATION_TAGS = new Set(['courtesy', 'comp_trial', 'compensation']);

function tagOf(booking) {
  return String(booking && (booking.lessonTag || booking.quotaType || booking.type) || '').toLowerCase();
}

function sumField(rows, field) {
  return rows.reduce((total, row) => total + Math.max(0, Number(row[field] || 0)), 0);
}

function buildStudentRows({ students = [], bookings = [], packages = [], complaints = [] } = {}) {
  const realStudents = filterRealRecords(students);
  const realBookings = filterRealRecords(bookings);
  const realPackages = filterRealRecords(packages);
  const realComplaints = filterRealRecords(complaints);
  return realStudents.map(student => {
    const studentBookings = realBookings.filter(row => row.studentId === student.studentId);
    const studentPackages = realPackages.filter(row => row.studentId === student.studentId);
    const tags = studentBookings.map(tagOf);
    const embeddedComplaints = Array.isArray(student.complaintRecords) ? student.complaintRecords :
      (Array.isArray(student.complaints) ? student.complaints :
        (Array.isArray(student.complaintHistory) ? student.complaintHistory : []));
    const studentComplaints = realComplaints.filter(row => row.studentId === student.studentId);
    return {
      studentId: student.studentId,
      accountId: student.accountId || '',
      name: student.name || '未命名学员',
      gradeLevel: student.gradeLevel || student.grade || '',
      phone: student.phone || '',
      school: student.school || '',
      subjects: Array.isArray(student.subjects) ? student.subjects : [],
      status: student.status || '',
      bookingCount: studentBookings.length,
      courseCount: studentBookings.filter(isCourseRecord).length,
      trialCount: tags.filter(tag => TRIAL_TAGS.has(tag)).length,
      giftCount: tags.filter(tag => GIFT_TAGS.has(tag)).length,
      compensationCount: tags.filter(tag => COMPENSATION_TAGS.has(tag)).length,
      complaintCount: studentComplaints.length || embeddedComplaints.length,
      packageCount: studentPackages.length,
      remainingLessons: sumField(studentPackages, 'remainingLessons'),
      pendingLessons: sumField(studentPackages, 'pendingLessons'),
      usedLessons: sumField(studentPackages, 'usedLessons'),
      noShowLessons: sumField(studentPackages, 'noShowLessons'),
      voidedLessons: sumField(studentPackages, 'voidedLessons'),
      trialQuotaRemaining: Number(student.trialQuotaRemaining || 0),
      compensationTrialRemaining: Number(student.compensationTrialRemaining || 0),
      regularHoursRemaining: Number(student.regularHoursRemaining || 0)
    };
  });
}

function buildTeacherRows({ teachers = [], bookings = [], packages = [] } = {}) {
  const realTeachers = filterRealRecords(teachers);
  const realBookings = filterRealRecords(bookings);
  const realPackages = filterRealRecords(packages);
  return realTeachers.map(teacher => {
    const teacherBookings = realBookings.filter(row => row.teacherId === teacher.teacherId);
    const teacherPackages = realPackages.filter(row => row.teacherId === teacher.teacherId);
    return {
      teacherId: teacher.teacherId,
      accountId: teacher.accountId || '',
      name: teacher.name || '未命名教师',
      school: teacher.school || '',
      grade: teacher.grade || '',
      avatarUrl: teacher.avatarUrl || '',
      subjects: Array.isArray(teacher.subjects) ? teacher.subjects : [],
      status: teacher.status || '',
      reviewStatus: teacher.reviewStatus || '',
      internalLevel: teacher.internalLevel || '',
      internalScore: teacher.internalScore == null ? null : Number(teacher.internalScore),
      bookingCount: teacherBookings.length,
      courseCount: teacherBookings.filter(isCourseRecord).length,
      completedCount: teacherBookings.filter(row => row.status === 'completed').length,
      pendingCount: teacherBookings.filter(row => ['pending_teacher', 'confirmed', 'receipt_pending', 'receipt_sent', 'pending_review', 'revision_required', 'pending_parent_confirm', 'pending_confirm'].includes(row.status)).length,
      packageCount: teacherPackages.length,
      remainingLessons: sumField(teacherPackages, 'remainingLessons'),
      pendingLessons: sumField(teacherPackages, 'pendingLessons'),
      usedLessons: sumField(teacherPackages, 'usedLessons'),
      noShowLessons: sumField(teacherPackages, 'noShowLessons'),
      voidedLessons: sumField(teacherPackages, 'voidedLessons'),
      giftQuotaHours: Number(teacher.giftQuotaHours || 0),
      giftQuotaUsedHours: Number(teacher.giftQuotaUsedHours || 0),
      violationCount: Array.isArray(teacher.violations) ? teacher.violations.length : Number(teacher.violationCount || 0)
    };
  });
}


function buildCategoryStats({ dataMode = 'real', bookings = [], operationHistory = [], receipts = [] } = {}) {
  const realBookings = filterRecordsForMode(bookings, dataMode);
  const realHistory = filterRecordsForMode(operationHistory, dataMode);
  const realReceipts = filterRecordsForMode(receipts, dataMode);
  const categories = {
    studentOrders: realBookings.filter(row => Boolean(row.studentId)),
    teacherOrders: realBookings.filter(row => Boolean(row.teacherId)),
    studentCourses: realBookings.filter(row => Boolean(row.studentId) && isCourseRecord(row)),
    teacherCourses: realBookings.filter(row => Boolean(row.teacherId) && isCourseRecord(row))
  };
  const result = {};
  for (const [key, rows] of Object.entries(categories)) {
    const ids = new Set(rows.map(row => row.bookingId).filter(Boolean));
    const relatedHistory = realHistory.filter(row => ids.has(row.targetId));
    const relatedReceipts = realReceipts.filter(row => ids.has(row.bookingId));
    result[key] = {
      count: rows.length,
      completed: rows.filter(row => row.status === 'completed').length,
      pending: rows.filter(row => ['pending_teacher', 'confirmed', 'receipt_pending', 'receipt_sent', 'pending_review', 'revision_required', 'pending_parent_confirm', 'pending_confirm'].includes(row.status)).length,
      voided: rows.filter(row => row.status === 'voided').length,
      noShow: rows.filter(row => row.status === 'no_show').length,
      operationCount: relatedHistory.length,
      receiptCount: relatedReceipts.length
    };
  }
  return result;
}

module.exports = {
  filterRecordsForMode,
  buildCategoryStats,
  buildStudentRows,
  buildTeacherRows,
  COURSE_STATUSES,
  CATEGORIES,
  filterRealRecords,
  isCourseRecord,
  buildDataCenterRows,
  buildDataCenterSummary
};
