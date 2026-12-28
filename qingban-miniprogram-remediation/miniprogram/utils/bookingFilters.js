const BOOKING_FILTERS = {
  all: [
    'pending_teacher','confirmed','awaiting_receipt','pending_review','revision_required',
    'pending_parent_confirm','pending_confirm','completed','teacher_rejected','reversed',
    'recalled','voided','cancelled','no_show'
  ],
  pending: [
    'pending_teacher','confirmed','awaiting_receipt','pending_review','revision_required',
    'pending_parent_confirm','pending_confirm'
  ],
  completed: ['completed'],
  otherEnded: ['teacher_rejected','reversed','recalled','voided','cancelled','no_show']
};

function filterBookings(rows, category = 'all', keyword = '', typeMap = {}) {
  const source = Array.isArray(rows) ? rows : [];
  const allowed = new Set(BOOKING_FILTERS[category] || BOOKING_FILTERS.all);
  const needle = String(keyword || '').trim().toLocaleLowerCase();
  return source.filter(row => {
    if (!allowed.has(row && row.status)) return false;
    if (!needle) return true;
    const typeLabel = typeMap[row.type] || '';
    const tagLabel = typeMap[row.lessonTag] || '';
    const haystack = [
      row.teacherName, row.subject, row.type, row.lessonTag, typeLabel, tagLabel
    ].map(value => String(value || '').toLocaleLowerCase()).join(' ');
    return haystack.includes(needle);
  });
}

module.exports = { BOOKING_FILTERS, filterBookings };
