const PROBLEM_TYPES = ['课堂质量','老师沟通','预约履约','回执内容','其他'];

function buildComplaintRecord({ student, booking, teacher, problemType, description, mode, operatorId, now }) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('投诉数据模式无效');
  const type = String(problemType || '').trim();
  const detail = String(description || '').trim();
  if (!PROBLEM_TYPES.includes(type)) throw new Error('请选择有效的问题类型');
  if (!detail || detail.length > 1000) throw new Error('请填写具体问题，最多1000字');
  if (!student || student.role !== 'student' || !student._id) throw new Error('学员身份无效');
  if (!booking || !booking._id || booking.studentId !== student._id || !booking.teacherId) throw new Error('约课记录不存在或不属于当前学员');
  if (!teacher || teacher._id !== booking.teacherId) throw new Error('约课老师关联不匹配');
  const marker = mode === 'demo'
    ? { isDemo: true, dataOrigin: 'demo' }
    : { isDemo: false, dataOrigin: 'real' };
  for (const row of [student, booking, teacher]) {
    if (mode === 'demo' && !(row.isDemo === true && row.dataOrigin === 'demo')) {
      throw new Error('投诉关联记录不属于示例数据');
    }
    if (mode === 'real' && !(row.isDemo === false && row.dataOrigin === 'real')) {
      throw new Error('投诉关联记录不属于真实数据');
    }
  }
  const createdAt = String(now || new Date().toISOString());
  return {
    ...marker,
    studentId: student._id,
    studentName: String(student.name || ''),
    teacherId: teacher._id,
    teacherName: String(teacher.name || ''),
    bookingId: booking._id,
    subject: String(booking.subject || ''),
    scheduledAt: String(booking.scheduledAt || ''),
    problemType: type,
    description: detail,
    status: 'pending',
    createdBy: String(operatorId || student._id),
    createdAt,
    updatedAt: createdAt,
    operationHistory: [{ action: 'student_submit_complaint', by: String(operatorId || student._id), at: createdAt, dataMode: mode }]
  };
}

module.exports = { PROBLEM_TYPES, buildComplaintRecord };
