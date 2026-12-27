const HEADERS = ['订单ID', '类型', '课程标签', '状态', '学员', '老师', '科目', '上课时间', '时长(h)', '课时包ID', '回放链接'];

function isDemoRecord(row) {
  return Boolean(row && (row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo'));
}

function filterExportableBookings(bookings, demoIds = {}) {
  const userIds = demoIds.userIds || new Set();
  const teacherIds = demoIds.teacherIds || new Set();
  const packageIds = demoIds.packageIds || new Set();
  return (Array.isArray(bookings) ? bookings : []).filter(booking =>
    !isDemoRecord(booking) &&
    !userIds.has(booking.studentId) &&
    !teacherIds.has(booking.teacherId) &&
    !packageIds.has(booking.packageId)
  );
}

function createWorkbookBuffer(bookings, XLSX) {
  if (!XLSX || !XLSX.utils || typeof XLSX.write !== 'function') {
    throw new Error('XLSX 导出组件未正确加载');
  }
  const rows = (Array.isArray(bookings) ? bookings : []).map(booking => [
    booking._id || '',
    booking.type || '',
    booking.lessonTag || booking.type || '',
    booking.status || '',
    booking.studentName || '',
    booking.teacherName || '',
    booking.subject || '',
    booking.scheduledAt || '',
    Number(booking.durationHours || 1),
    booking.packageId || '',
    booking.lessonLog && booking.lessonLog.replayLink || ''
  ]);
  const worksheet = XLSX.utils.aoa_to_sheet([HEADERS, ...rows]);
  worksheet['!cols'] = [
    { wch: 22 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 18 },
    { wch: 18 }, { wch: 16 }, { wch: 26 }, { wch: 12 }, { wch: 22 }, { wch: 42 }
  ];
  if (rows.length) worksheet['!autofilter'] = { ref: `A1:K${rows.length + 1}` };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '课程记录');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', cellDates: false });
}

module.exports = { filterExportableBookings, createWorkbookBuffer, HEADERS };
