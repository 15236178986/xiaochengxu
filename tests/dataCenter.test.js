'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  COURSE_STATUSES,
  isCourseRecord,
  buildDataCenterRows,
  buildDataCenterSummary,
  buildCategoryStats,
  filterRealRecords
} = require('../cloudfunctions/dataService/dataCenter');

const source = {
  students: [
    { studentId: 's1', name: '学员甲', gradeLevel: '高二', dataMode: 'real', isDeleted: false },
    { studentId: 's2', name: '学员乙', gradeLevel: '初三', dataMode: 'real', isDeleted: false },
    { studentId: 'sd', name: '示例学员', dataMode: 'demo', isDeleted: false }
  ],
  teachers: [
    { teacherId: 't1', name: '教师甲', internalLevel: 'A', dataMode: 'real', isDeleted: false },
    { teacherId: 't2', name: '教师乙', internalLevel: 'B', dataMode: 'real', isDeleted: false },
    { teacherId: 'td', name: '示例教师', dataMode: 'demo', isDeleted: false }
  ],
  packages: [
    { packageId: 'p1', studentId: 's1', teacherId: 't1', remainingLessons: 4, totalLessons: 10, dataMode: 'real', isDeleted: false },
    { packageId: 'pd', studentId: 'sd', teacherId: 'td', remainingLessons: 99, totalLessons: 99, dataMode: 'demo', isDeleted: false }
  ],
  bookings: [
    { bookingId: 'b1', studentId: 's1', teacherId: 't1', packageId: 'p1', subject: '高中数学', quotaType: 'regular', status: 'completed', scheduledAt: 1000, completedAt: 2000, dataMode: 'real', isDeleted: false },
    { bookingId: 'b2', studentId: 's1', teacherId: 't2', subject: '高中英语', quotaType: 'trial', status: 'pending_teacher', scheduledAt: 3000, dataMode: 'real', isDeleted: false },
    { bookingId: 'b3', studentId: 's2', teacherId: 't2', subject: '初中数学', quotaType: 'regular', status: 'confirmed', scheduledAt: 4000, dataMode: 'real', isDeleted: false },
    { bookingId: 'b4', studentId: 's2', teacherId: 't2', subject: '初中数学', quotaType: 'regular', status: 'cancelled', scheduledAt: 5000, dataMode: 'real', isDeleted: false },
    { bookingId: 'bd', studentId: 'sd', teacherId: 'td', subject: '示例课程', status: 'completed', dataMode: 'demo', isDeleted: false },
    { bookingId: 'bu', studentId: 's1', teacherId: 't1', subject: '未分类历史', status: 'completed', isDeleted: false }
  ],
  receipts: [
    { receiptId: 'r1', bookingId: 'b1', durationMinutes: 60, replayUrl: 'https://meeting.tencent.com/replay/1', dataMode: 'real', isDeleted: false }
  ],
  operationHistory: [
    { logId: 'l1', targetType: 'booking', targetId: 'b1', action: 'confirm', dataMode: 'real' },
    { logId: 'ld', targetType: 'booking', targetId: 'bd', action: 'demo-action', dataMode: 'demo' }
  ]
};

test('real-data filter excludes demo, deleted and unclassified records', () => {
  const rows = filterRealRecords([
    { id: 'real', dataMode: 'real', isDeleted: false },
    { id: 'demo', dataMode: 'demo', isDeleted: false },
    { id: 'deleted', dataMode: 'real', isDeleted: true },
    { id: 'unclassified' }
  ]);
  assert.deepEqual(rows.map(row => row.id), ['real']);
});

test('four views have independent student/teacher perspectives and exact course lifecycle rules', () => {
  assert.equal(isCourseRecord({ status: 'completed' }), true);
  assert.equal(isCourseRecord({ status: 'pending_review' }), true);
  assert.equal(isCourseRecord({ status: 'confirmed' }), true);
  assert.equal(isCourseRecord({ status: 'pending_teacher' }), false);
  assert.equal(isCourseRecord({ status: 'cancelled' }), false);
  assert.ok(COURSE_STATUSES.has('voided'));

  const common = { ...source, page: 1, pageSize: 20 };
  const studentOrders = buildDataCenterRows({ ...common, category: 'studentOrders' });
  const teacherOrders = buildDataCenterRows({ ...common, category: 'teacherOrders' });
  const studentCourses = buildDataCenterRows({ ...common, category: 'studentCourses' });
  const teacherCourses = buildDataCenterRows({ ...common, category: 'teacherCourses' });

  assert.deepEqual(studentOrders.rows.map(row => row.bookingId), ['b1', 'b2', 'b3', 'b4']);
  assert.deepEqual(teacherOrders.rows.map(row => row.bookingId), ['b1', 'b2', 'b3', 'b4']);
  assert.deepEqual(studentCourses.rows.map(row => row.bookingId), ['b1', 'b3']);
  assert.deepEqual(teacherCourses.rows.map(row => row.bookingId), ['b1', 'b3']);
  assert.equal(studentOrders.rows[0].studentName, '学员甲');
  assert.equal(studentOrders.rows[0].teacherName, '教师甲');
  assert.equal(studentOrders.rows[0].packageRemainingLessons, 4);
  assert.equal(studentOrders.rows[0].receipt.durationMinutes, 60);
  assert.equal(studentOrders.rows[0].operationHistory.length, 1);
});

test('four-category summary deduplicates a booking visible in both student and teacher views', () => {
  const summary = buildDataCenterSummary(source);
  assert.equal(summary.studentCount, 2);
  assert.equal(summary.teacherCount, 2);
  assert.equal(summary.uniqueOrders, 4);
  assert.equal(summary.uniqueCourses, 2);
  assert.equal(summary.uniqueRecordsAcrossFourCategories, 4);
  assert.equal(summary.categoryRowCountSum, 12);
  assert.equal(summary.packageCount, 1);
  assert.equal(summary.operationHistoryCount, 1);
  assert.equal(summary.receiptCount, 1);
});

test('search and pagination apply after real-mode and category filtering', () => {
  const result = buildDataCenterRows({
    ...source,
    category: 'teacherOrders',
    query: '高中英语',
    page: 1,
    pageSize: 1
  });
  assert.equal(result.total, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].bookingId, 'b2');
  assert.equal(result.page, 1);
  assert.equal(result.totalPages, 1);
});

test('student and teacher directories expose operational summaries without mixing packages into orders', () => {
  const { buildStudentRows, buildTeacherRows } = require('../cloudfunctions/dataService/dataCenter');
  const students = buildStudentRows(source);
  const teachers = buildTeacherRows(source);
  const student = students.find(row => row.studentId === 's1');
  const teacher = teachers.find(row => row.teacherId === 't1');
  assert.equal(student.bookingCount, 2);
  assert.equal(student.courseCount, 1);
  assert.equal(student.packageCount, 1);
  assert.equal(student.remainingLessons, 4);
  assert.equal(teacher.bookingCount, 1);
  assert.equal(teacher.courseCount, 1);
  assert.equal(teacher.packageCount, 1);
  assert.equal(teacher.remainingLessons, 4);
  assert.equal(buildDataCenterSummary(source).uniqueOrders, 4);
});

test('dashboard aggregates follow the selected mode while the data-center views remain real-only', () => {
  const demoSummary = buildDataCenterSummary({ ...source, dataMode: 'demo' });
  const demoStats = buildCategoryStats({ ...source, dataMode: 'demo' });
  assert.equal(demoSummary.studentCount, 1);
  assert.equal(demoSummary.teacherCount, 1);
  assert.equal(demoSummary.uniqueOrders, 1);
  assert.equal(demoSummary.packageCount, 1);
  assert.equal(demoStats.studentOrders.count, 1);
  assert.equal(demoStats.teacherOrders.count, 1);
  assert.equal(buildDataCenterRows({ ...source, category: 'studentOrders' }).rows.some(row => row.bookingId === 'bd'), false);
});
