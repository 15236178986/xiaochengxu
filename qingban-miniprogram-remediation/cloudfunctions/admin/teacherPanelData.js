const PENDING_STATUSES = new Set([
  'pending_teacher','confirmed','pending_review','revision_required',
  'pending_parent_confirm','pending_confirm'
]);

function sum(rows, field) {
  return rows.reduce((total, row) => { const value=Number(row && row[field] || 0); return total + (Number.isFinite(value) && value > 0 ? value : 0); }, 0);
}

function buildTeacherPanelData({ teacher, internal = null, bookings = [], packages = [], students = [], limit = 20 } = {}) {
  if (!teacher || !teacher._id) throw new Error('缺少教师信息');
  const teacherBookings = (Array.isArray(bookings) ? bookings : []).filter(row => row && row.teacherId === teacher._id);
  const teacherPackages = (Array.isArray(packages) ? packages : []).filter(row => row && row.teacherId === teacher._id && row.status !== 'deleted');
  const studentIds = new Set([
    ...teacherBookings.map(row => row.studentId).filter(Boolean),
    ...teacherPackages.map(row => row.studentId).filter(Boolean)
  ]);
  const teacherStudents = (Array.isArray(students) ? students : [])
    .filter(row => row && studentIds.has(row._id))
    .map(row => ({
      _id: row._id,
      name: row.name || '未命名学员',
      grade: row.grade || '',
      status: row.status || 'active',
      bookingCount: teacherBookings.filter(booking => booking.studentId === row._id).length,
      packageCount: teacherPackages.filter(pkg => pkg.studentId === row._id).length
    }))
    .sort((a,b) => String(a.name).localeCompare(String(b.name)));
  const recentLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const recentBookings = teacherBookings.slice().sort((a,b) =>
    new Date(b.scheduledAt || b.updatedAt || b.createdAt || 0).getTime() -
    new Date(a.scheduledAt || a.updatedAt || a.createdAt || 0).getTime()
  ).slice(0, recentLimit).map(row => ({
    _id: row._id,
    studentId: row.studentId,
    studentName: row.studentName || '',
    subject: row.subject || '',
    type: row.type || '',
    lessonTag: row.lessonTag || row.type || '',
    status: row.status || '',
    scheduledAt: row.scheduledAt || '',
    updatedAt: row.updatedAt || row.createdAt || '',
    operationHistory: Array.isArray(row.operationHistory) ? row.operationHistory : []
  }));
  return {
    teacher: { ...teacher, internal },
    internal,
    operationHistory: Array.isArray(teacher.operationHistory) ? teacher.operationHistory : [],
    teacherGiftHistory: Array.isArray(teacher.teacherGiftHistory) ? teacher.teacherGiftHistory : [],
    stats: {
      totalBookings: teacherBookings.length,
      completedBookings: teacherBookings.filter(row => row.status === 'completed').length,
      pendingBookings: teacherBookings.filter(row => PENDING_STATUSES.has(row.status)).length,
      voidedBookings: teacherBookings.filter(row => row.status === 'voided').length,
      noShowBookings: teacherBookings.filter(row => row.status === 'no_show').length,
      formalBookings: teacherBookings.filter(row => row.type === 'formal').length,
      trialBookings: teacherBookings.filter(row => ['trial','comp_trial'].includes(row.lessonTag || row.type)).length,
      activePackages: teacherPackages.filter(row => row.status === 'active').length,
      pendingClosePackages: teacherPackages.filter(row => row.status === 'pending_close').length,
      closedPackages: teacherPackages.filter(row => row.status === 'closed').length,
      totalPackages: teacherPackages.length,
      studentCount: teacherStudents.length,
      totalLessons: sum(teacherPackages, 'totalLessons'),
      remainingLessons: sum(teacherPackages, 'remainingLessons'),
      pendingLessons: sum(teacherPackages, 'pendingLessons'),
      usedLessons: sum(teacherPackages, 'usedLessons'),
      noShowLessons: sum(teacherPackages, 'noShowLessons'),
      voidedLessons: sum(teacherPackages, 'voidedLessons')
    },
    packages: teacherPackages.map(row => ({
      _id: row._id,
      studentId: row.studentId,
      studentName: row.studentName || '',
      subject: row.subject || '',
      status: row.status || '',
      totalLessons: Number(row.totalLessons || 0),
      remainingLessons: Number(row.remainingLessons || 0),
      pendingLessons: Number(row.pendingLessons || 0),
      usedLessons: Number(row.usedLessons || 0),
      noShowLessons: Number(row.noShowLessons || 0),
      voidedLessons: Number(row.voidedLessons || 0),
      operationHistory: Array.isArray(row.operationHistory) ? row.operationHistory : []
    })),
    students: teacherStudents,
    recentBookings
  };
}

module.exports = { buildTeacherPanelData };
