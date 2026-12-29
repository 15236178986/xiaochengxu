const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function validLessonLog(knowledgePoints='一次函数') {
  return {
    dateDuration: '2026-12-27 · 1小时',
    knowledgePoints,
    performanceTags: ['专注认真'],
    performanceNote: '课堂表现良好',
    weakPoints: '需要加强基础概念',
    homework: '完成课后练习',
    nextPlan: '下次复习并巩固',
    replayLink: 'https://meeting.tencent.com/dm/demo-replay'
  };
}

async function invokeCloudFunction(kind, event, documents) {
  const entryPath = require.resolve('../cloudfunctions/' + kind + '/index');
  const flowPath = require.resolve('../cloudfunctions/' + kind + '/lessonFlow');
  delete require.cache[entryPath];
  delete require.cache[flowPath];

  const admin = { _id: 'admin-1', _openid: 'admin-openid', role: 'admin', isDemo: false, dataOrigin: 'real' };
  const rowsFor = name => {
    const source = documents[name] || {};
    const rows = Array.isArray(source) ? source : Object.values(source);
    return name === 'users' ? [admin, ...rows.filter(row => row._id !== admin._id)] : rows;
  };
  const matches = (row, filters) => Object.entries(filters || {}).every(([key, value]) => row && row[key] === value);
  const makeQuery = (name, filters = {}, offset = 0, pageSize = 100) => ({
    skip(nextOffset) { return makeQuery(name, filters, nextOffset, pageSize); },
    limit(nextSize) { return makeQuery(name, filters, offset, nextSize); },
    orderBy() { return this; },
    async get() { return { data: rowsFor(name).filter(row => matches(row, filters)).slice(offset, offset + pageSize) }; }
  });
  const db = {
    command: { inc: value => ({ $inc: value }) },
    collection(name) {
      return {
        where(filters) { return makeQuery(name, filters); },
        skip(offset) { return makeQuery(name, {}, offset); },
        limit(size) { return makeQuery(name, {}, 0, size); },
        orderBy() { return makeQuery(name); },
        get() { return makeQuery(name).get(); },
        doc(id) {
          return {
            get: async () => ({ data: rowsFor(name).find(row => row && row._id === id) || null }),
            update: async ({ data }) => {
              const row = rowsFor(name).find(item => item && item._id === id);
              if (!row) throw new Error('document not found: ' + name + '/' + id);
              Object.assign(row, data || {});
              return { stats: { updated: 1 } };
            },
            set: async ({ data }) => {
              const source = documents[name] || (documents[name] = []);
              const row = { _id: id, ...(data || {}) };
              if (Array.isArray(source)) source.push(row);
              else source[id] = row;
              return { _id: id };
            }
          };
        },
        add: async ({ data }) => {
          const source = documents[name] || (documents[name] = []);
          const row = { _id: 'generated-' + name + '-' + rowsFor(name).length, ...(data || {}) };
          if (Array.isArray(source)) source.push(row);
          else source[row._id] = row;
          return { _id: row._id };
        }
      };
    },
    async runTransaction(callback) { return callback(db); }
  };
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: 'admin-openid' }; },
    async uploadFile() { return { fileID: 'cloud://test/export.xlsx' }; }
  };

  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const main = require(entryPath).main;
    return await main(event);
  } finally {
    Module._load = originalLoad;
    delete require.cache[entryPath];
    delete require.cache[flowPath];
  }
}

const demoStudent = { _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo' };
const realStudent = { _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' };
const demoTeacher = { _id: 'teacher-demo', userId: 'teacher-user-demo', isDemo: true, dataOrigin: 'demo' };
const demoTeacherOwner = { _id: 'teacher-user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true, dataOrigin: 'demo' };
const realTeacherOwner = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-demo', isDemo: false, dataOrigin: 'real' };

test('student cloud entry accepts a demo target only for an authenticated real admin in demo mode', async () => {
  const result = await invokeCloudFunction('student', { action: 'unknown', previewStudentId: demoStudent._id, dataMode: 'demo' }, { users: { [demoStudent._id]: demoStudent } });
  assert.equal(result.message, '未知 student 操作');
});

test('student cloud entry rejects a real target when admin selects demo mode', async () => {
  const result = await invokeCloudFunction('student', { action: 'unknown', previewStudentId: realStudent._id, dataMode: 'demo' }, { users: { [realStudent._id]: realStudent } });
  assert.match(result.message, /student data mode mismatch/i);
});

test('student demo preview passes the mode gate and validates required booking fields', async () => {
  const result = await invokeCloudFunction('student', { action: 'createBooking', previewStudentId: demoStudent._id, dataMode: 'demo' }, { users: { [demoStudent._id]: demoStudent } });
  assert.equal(result.ok, false);
  assert.match(result.message, /请完整选择老师、科目与预约时间/);
});

test('teacher cloud entry accepts demo profile and demo owner only in demo mode', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'unknown', previewTeacherId: demoTeacher._id, dataMode: 'demo' }, {
    teachers: { [demoTeacher._id]: demoTeacher },
    users: { [demoTeacherOwner._id]: demoTeacherOwner }
  });
  assert.equal(result.message, '未知 teacher 操作');
});

test('teacher cloud entry rejects mixed-mode teacher profile and owner', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'unknown', previewTeacherId: demoTeacher._id, dataMode: 'demo' }, {
    teachers: { [demoTeacher._id]: demoTeacher },
    users: { [realTeacherOwner._id]: realTeacherOwner }
  });
  assert.match(result.message, /teacher ownership mismatch|teacher data mode mismatch/i);
});

test('teacher demo preview updates only the demo teacher profile', async () => {
  const documents = {
    teachers: { [demoTeacher._id]: { ...demoTeacher, tagline: 'Before' } },
    users: { [demoTeacherOwner._id]: demoTeacherOwner }
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'updateProfile',
    previewTeacherId: demoTeacher._id,
    dataMode: 'demo',
    tagline: 'Updated demo profile'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(documents.teachers[demoTeacher._id].tagline, 'Updated demo profile');
  assert.equal(documents.teachers[demoTeacher._id].isDemo, true);
  assert.equal(documents.teachers[demoTeacher._id].dataOrigin, 'demo');
});

test('teacher real preview remains read-only', async () => {
  const realTeacher = { _id: 'teacher-real', userId: 'teacher-user-real', isDemo: false, dataOrigin: 'real', tagline: 'Real profile' };
  const realOwner = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
  const documents = { teachers: { [realTeacher._id]: realTeacher }, users: { [realOwner._id]: realOwner } };
  const result = await invokeCloudFunction('teacher', {
    action: 'updateProfile',
    previewTeacherId: realTeacher._id,
    dataMode: 'real',
    tagline: 'Must not change'
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
  assert.equal(realTeacher.tagline, 'Real profile');
});


const demoTeacherForLists = { ...demoTeacher, name: 'Demo teacher', subjects: ['数学'], auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
const realTeacherForLists = { _id: 'teacher-real', userId: 'teacher-user-real', name: 'Real teacher', isDemo: false, dataOrigin: 'real', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
const demoStudentOwner = { _id: 'student-demo', role: 'student', name: 'Demo student', isDemo: true, dataOrigin: 'demo' };
const realStudentOwner = { _id: 'student-real', role: 'student', name: 'Real student', isDemo: false, dataOrigin: 'real' };
const realTeacherOwnerForLists = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
const demoPackage = { _id: 'package-demo', studentId: 'student-demo', teacherId: 'teacher-demo', status: 'active', isDemo: true, dataOrigin: 'demo' };
const realPackage = { _id: 'package-real', studentId: 'student-real', teacherId: 'teacher-real', status: 'active', isDemo: false, dataOrigin: 'real' };
const demoBooking = { _id: 'booking-demo', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-demo', type: 'formal', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo' };
const demoBooking2 = { _id: 'booking-demo-2', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-demo', type: 'formal', status: 'confirmed', isDemo: true, dataOrigin: 'demo' };
const realBooking = { _id: 'booking-real', studentId: 'student-real', teacherId: 'teacher-real', packageId: 'package-real', type: 'formal', status: 'pending_teacher', isDemo: false, dataOrigin: 'real' };

test('student demo preview lists only demo teachers', async () => {
  const result = await invokeCloudFunction('student', { action: 'listTeachers', previewStudentId: demoStudentOwner._id, dataMode: 'demo', subject: '数学' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists]
  });
  assert.deepEqual(result.teachers.map(row => row._id), ['teacher-demo']);
});

test('student demo preview lists only demo packages', async () => {
  const result = await invokeCloudFunction('student', { action: 'listMyPackages', previewStudentId: demoStudentOwner._id, dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage]
  });
  assert.deepEqual(result.packages.map(row => row._id), ['package-demo']);
});

test('teacher demo preview dashboard counts only demo packages and bookings', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'getDashboard', previewTeacherId: demoTeacherForLists._id, dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, demoBooking2, realBooking],
    app_config: { 'global_config': {} }
  });
  assert.equal(result.stats.activePackages, 1);
  assert.equal(result.stats.pendingTeacher, 1);
});


test('admin demo correction records the authenticated admin user id rather than the raw openid', async () => {
  const student = { ...demoStudent, name: '示例学员' };
  const owner = { ...demoTeacherOwner };
  const teacher = { ...demoTeacher };
  const pkg = { _id: 'package-demo-correction-actor', studentId: student._id, teacherId: teacher._id, isDemo: true, dataOrigin: 'demo' };
  const booking = {
    _id: 'booking-demo-correction-actor', studentId: student._id, teacherId: teacher._id,
    packageId: pkg._id, type: 'formal', status: 'completed',
    lessonLog: { knowledgePoints: '原知识点', replayLink: 'https://example.com/replay' },
    operationHistory: [], isDemo: true, dataOrigin: 'demo'
  };
  const documents = {
    users: [student, owner],
    teachers: [teacher],
    packages: [pkg],
    bookings: [booking],
    lesson_log_versions: []
  };

  const result = await invokeCloudFunction('admin', {
    action: 'correctCompletedLesson',
    bookingId: booking._id,
    correctedLessonLog: { knowledgePoints: '更正知识点', replayLink: 'https://example.com/corrected' },
    reason: '更正课堂记录',
    dataMode: 'demo'
  }, documents);

  assert.equal(result.ok, true, result.message);
  assert.equal(booking.status, 'reversed');
  assert.equal(booking.operationHistory.at(-1).by, 'admin-1');
  assert.notEqual(booking.operationHistory.at(-1).by, 'admin-openid');
});

test('admin dashboard demo mode returns only demo operational records', async () => {
  const result = await invokeCloudFunction('admin', { action: 'getDashboard', dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, demoBooking2, realBooking]
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.students.map(row => row._id), ['student-demo']);
  assert.deepEqual(result.teachers.map(row => row._id), ['teacher-demo']);
  assert.deepEqual(result.packages.map(row => row._id), ['package-demo']);
  assert.deepEqual(result.bookings.map(row => row._id), ['booking-demo', 'booking-demo-2']);
});

test('admin dashboard real mode excludes demo and unclassified records', async () => {
  const result = await invokeCloudFunction('admin', { action: 'getDashboard', dataMode: 'real' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists, { _id: 'student-unknown', role: 'student' }],
    teachers: [demoTeacherForLists, realTeacherForLists, { _id: 'teacher-unknown', userId: 'user-unknown' }],
    packages: [demoPackage, realPackage, { _id: 'package-unknown', studentId: 'student-unknown', teacherId: 'teacher-unknown' }],
    bookings: [demoBooking, realBooking, { _id: 'booking-unknown', studentId: 'student-unknown', teacherId: 'teacher-unknown', type: 'trial' }]
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.students.map(row => row._id), ['student-real']);
  assert.deepEqual(result.teachers.map(row => row._id), ['teacher-real']);
  assert.deepEqual(result.packages.map(row => row._id), ['package-real']);
  assert.deepEqual(result.bookings.map(row => row._id), ['booking-real']);
});

test('admin lesson booking list and CSV export respect demo mode', async () => {
  const documents = {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, demoBooking2, realBooking]
  };
  const bookings = await invokeCloudFunction('admin', { action: 'listLessonBookings', dataMode: 'demo' }, documents);
  assert.deepEqual(bookings.bookings.map(row => row._id), ['booking-demo', 'booking-demo-2']);
  const csv = await invokeCloudFunction('admin', { action: 'exportCsv', dataMode: 'demo' }, documents);
  assert.equal(csv.count, 2);
  assert.match(csv.csv, /booking-demo/);
  assert.doesNotMatch(csv.csv, /booking-real/);
});

test('admin XLSX export in demo mode includes demo rows only', async () => {
  const result = await invokeCloudFunction('admin', { action: 'exportXlsx', dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, demoBooking2, realBooking]
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(result.fileID, 'cloud://test/export.xlsx');
});


test('admin dashboard rejects invalid data mode instead of falling back to real data', async () => {
  const result = await invokeCloudFunction('admin', { action: 'getDashboard', dataMode: 'unknown' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, realBooking]
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /invalid data mode/i);
});


test('admin demo mode blocks real-account invite-code creation', async () => {
  const result = await invokeCloudFunction('admin', { action: 'generateInviteCode', role:'student', dataMode: 'demo' }, {});
  assert.equal(result.ok, false);
  assert.match(result.message, /真实账号绑定或全局系统配置/);
});

test('admin demo mode blocks global configuration writes', async () => {
  const result = await invokeCloudFunction('admin', { action: 'updateConfig', wecomInviteText: 'unsafe', dataMode: 'demo' }, {});
  assert.equal(result.ok, false);
  assert.match(result.message, /真实账号绑定或全局系统配置/);
});

test('admin lesson log versions are scoped to a booking in the selected mode', async () => {
  const result = await invokeCloudFunction('admin', { action: 'listLessonLogVersions', bookingId: 'booking-demo', dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, realBooking],
    lesson_log_versions: [
      { _id: 'version-demo', bookingId: 'booking-demo', version: 1, isDemo: true, dataOrigin: 'demo' },
      { _id: 'version-real', bookingId: 'booking-demo', version: 2, isDemo: false, dataOrigin: 'real' },
      { _id: 'version-unmarked', bookingId: 'booking-demo', version: 3 }
    ]
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.versions.map(row => row._id), ['version-demo']);
});

test('admin lesson log versions reject a booking from another mode', async () => {
  const result = await invokeCloudFunction('admin', { action: 'listLessonLogVersions', bookingId: 'booking-real', dataMode: 'demo' }, {
    users: [demoStudentOwner, demoTeacherOwner, realStudentOwner, realTeacherOwnerForLists],
    teachers: [demoTeacherForLists, realTeacherForLists],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, realBooking],
    lesson_log_versions: [{ _id: 'version-real', bookingId: 'booking-real', version: 1, isDemo: false, dataOrigin: 'real' }]
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /不属于当前数据模式/);
});


test('teacher demo preview accepts only a demo booking', async () => {
  const demoBooking = { _id: 'booking-demo-accept', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-demo', type: 'formal', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo' };
  const realBooking = { _id: 'booking-real-untouched', studentId: 'student-real', teacherId: 'teacher-real', packageId: 'package-real', type: 'formal', status: 'pending_teacher', isDemo: false, dataOrigin: 'real' };
  const documents = {
    teachers: [demoTeacher, realTeacherForLists],
    users: [demoTeacherOwner, demoStudentOwner, realTeacherOwnerForLists, realStudentOwner],
    packages: [demoPackage, realPackage],
    bookings: [demoBooking, realBooking]
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: demoBooking._id, decision: 'accept', meetingNote: '示例会议'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(demoBooking.status, 'confirmed');
  assert.equal(realBooking.status, 'pending_teacher');
});

test('teacher demo preview rejection restores only the linked demo formal credit', async () => {
  const pkg = { ...demoPackage, pendingLessons: 1, remainingLessons: 0, operationHistory: [] };
  const booking = { _id: 'booking-demo-reject', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: pkg._id, type: 'formal', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = {
    teachers: [demoTeacher],
    users: [demoTeacherOwner, demoStudentOwner],
    packages: [pkg],
    bookings: [booking]
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reject', rejectionReason: '示例拒绝'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(pkg.pendingLessons, 0);
  assert.equal(pkg.remainingLessons, 1);
  assert.equal(pkg.isDemo, true);
  assert.equal(pkg.dataOrigin, 'demo');
  assert.equal(booking.status, 'teacher_rejected');
  assert.equal(booking.rejectionEntitlementRestored, 'formal_credit');
});

test('teacher demo preview rejects a booking linked to a real package without writes', async () => {
  const pkg = { ...realPackage, pendingLessons: 1, remainingLessons: 0, operationHistory: [] };
  const booking = { _id: 'booking-demo-cross-package', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: pkg._id, type: 'formal', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = {
    teachers: [demoTeacher],
    users: [demoTeacherOwner, demoStudentOwner],
    packages: [pkg],
    bookings: [booking]
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reject', rejectionReason: '不应跨模式退课时'
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(pkg.pendingLessons, 1);
  assert.equal(pkg.remainingLessons, 0);
  assert.equal(booking.status, 'pending_teacher');
});

test('teacher real preview remains read-only for booking responses', async () => {
  const booking = { _id: 'booking-real-readonly', studentId: 'student-real', teacherId: 'teacher-real', packageId: 'package-real', type: 'formal', status: 'pending_teacher', isDemo: false, dataOrigin: 'real' };
  const documents = {
    teachers: [realTeacherForLists],
    users: [realTeacherOwnerForLists, realStudentOwner],
    packages: [realPackage],
    bookings: [booking]
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-real', dataMode: 'real',
    bookingId: booking._id, decision: 'accept'
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
  assert.equal(booking.status, 'pending_teacher');
});


test('teacher demo preview refuses to accept a demo booking linked to a real package', async () => {
  const pkg = { ...realPackage };
  const booking = { _id: 'booking-demo-cross-package-accept', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: pkg._id, type: 'formal', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo' };
  const documents = {
    teachers: [demoTeacher],
    users: [demoTeacherOwner, demoStudentOwner],
    packages: [pkg],
    bookings: [booking]
  };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'accept'
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(booking.status, 'pending_teacher');
});


test('teacher demo preview can reschedule a demo booking without touching real records', async () => {
  const booking = { _id: 'booking-demo-reschedule', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-demo', type: 'formal', status: 'confirmed', scheduledAt: '2026-12-29T10:00:00.000Z', isDemo: true, dataOrigin: 'demo' };
  const documents = { teachers: [demoTeacher], users: [demoTeacherOwner, demoStudentOwner], packages: [{ ...demoPackage }], bookings: [booking] };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reschedule', newScheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(booking.scheduledAt, '2026-12-30T10:00:00.000Z');
});

test('teacher demo preview rejection restores trial quota only on the demo student', async () => {
  const student = { ...demoStudentOwner, trialUsedCount: 1, trialQuota: 0, trialQuotaHistory: [] };
  const realStudentCopy = { ...realStudentOwner, trialUsedCount: 1, trialQuota: 0, trialQuotaHistory: [] };
  const booking = { _id: 'booking-demo-trial', studentId: student._id, teacherId: 'teacher-demo', type: 'trial', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo' };
  const documents = { teachers: [demoTeacher], users: [student, realStudentCopy, demoTeacherOwner], bookings: [booking] };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reject', rejectionReason: '示例试课拒绝'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(student.trialUsedCount, 0);
  assert.equal(student.trialQuota, 1);
  assert.equal(realStudentCopy.trialUsedCount, 1);
  assert.equal(realStudentCopy.trialQuota, 0);
});

test('teacher demo preview rejection restores management gift quota only on the demo student', async () => {
  const student = { ...demoStudentOwner, managementGiftQuota: 0, managementGiftHistory: [] };
  const realStudentCopy = { ...realStudentOwner, managementGiftQuota: 0, managementGiftHistory: [] };
  const booking = { _id: 'booking-demo-management-gift', studentId: student._id, teacherId: 'teacher-demo', type: 'management_gift', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo' };
  const documents = { teachers: [demoTeacher], users: [student, realStudentCopy, demoTeacherOwner], bookings: [booking] };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reject', rejectionReason: '示例管理赠课拒绝'
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(student.managementGiftQuota, 1);
  assert.equal(realStudentCopy.managementGiftQuota, 0);
});


test('teacher demo preview rejection restores compensation-trial quota only on the demo student', async () => {
  const student = { ...demoStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const realStudentCopy = { ...realStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const booking = { _id: 'booking-demo-comp-trial', studentId: student._id, teacherId: 'teacher-demo', type: 'comp_trial', status: 'pending_teacher', isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { teachers: [demoTeacher], users: [student, realStudentCopy, demoTeacherOwner], bookings: [booking] };
  const result = await invokeCloudFunction('teacher', {
    action: 'respondBooking', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, decision: 'reject', rejectionReason: '示例补偿试课拒绝'
  }, documents);

  assert.equal(result.ok, true, result.message);
  assert.equal(student.compTrialQuota, 1);
  assert.equal(student.compTrialQuotaHistory.length, 1);
  assert.equal(student.compTrialQuotaHistory[0].action, 'teacher_reject_comp_trial_refund');
  assert.equal(student.compTrialQuotaHistory[0].dataMode, 'demo');
  assert.equal(booking.status, 'teacher_rejected');
  assert.equal(booking.operationHistory.at(-1).dataMode, 'demo');
  assert.equal(realStudentCopy.compTrialQuota, 0);
  assert.equal(realStudentCopy.compTrialQuotaHistory.length, 0);
});

test('teacher demo preview can request close only for a demo package and demo student', async () => {
  const pkg = { ...demoPackage, status: 'active', remainingLessons: 0, pendingLessons: 0, operationHistory: [] };
  const documents = { teachers: [demoTeacher], users: [demoTeacherOwner, demoStudentOwner], packages: [pkg] };
  const result = await invokeCloudFunction('teacher', {
    action: 'requestClosePackage', previewTeacherId: 'teacher-demo', dataMode: 'demo', packageId: pkg._id
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(pkg.status, 'pending_close');
  assert.equal(pkg.isDemo, true);
  assert.equal(pkg.dataOrigin, 'demo');
});

test('teacher demo preview refuses close request when linked student belongs to real mode', async () => {
  const pkg = { ...demoPackage, studentId: 'student-real', status: 'active', remainingLessons: 0, pendingLessons: 0, operationHistory: [] };
  const documents = { teachers: [demoTeacher], users: [demoTeacherOwner, realStudentOwner], packages: [pkg] };
  const result = await invokeCloudFunction('teacher', {
    action: 'requestClosePackage', previewTeacherId: 'teacher-demo', dataMode: 'demo', packageId: pkg._id
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(pkg.status, 'active');
});

test('teacher real preview remains read-only for package close requests', async () => {
  const pkg = { ...realPackage, status: 'active', remainingLessons: 0, pendingLessons: 0, operationHistory: [] };
  const documents = { teachers: [realTeacherForLists], users: [realTeacherOwnerForLists, realStudentOwner], packages: [pkg] };
  const result = await invokeCloudFunction('teacher', {
    action: 'requestClosePackage', previewTeacherId: 'teacher-real', dataMode: 'real', packageId: pkg._id
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
  assert.equal(pkg.status, 'active');
});


test('teacher demo preview submits a demo receipt and marks every version as demo', async () => {
  const booking = { _id: 'booking-demo-receipt', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-demo', type: 'formal', status: 'confirmed', lessonLogVersion: 0, isDemo: true, dataOrigin: 'demo' };
  const documents = { teachers: [demoTeacher], users: [demoTeacherOwner, demoStudentOwner], packages: [{ ...demoPackage }], bookings: [booking], lesson_log_versions: [] };
  const result = await invokeCloudFunction('teacher', {
    action: 'submitLessonLog', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, lessonLog: validLessonLog('示例知识点')
  }, documents);
  assert.equal(result.ok, true);
  assert.equal(booking.status, 'pending_review');
  assert.equal(booking.lessonLogVersion, 1);
  assert.equal(documents.lesson_log_versions.length, 1);
  assert.equal(documents.lesson_log_versions[0].isDemo, true);
  assert.equal(documents.lesson_log_versions[0].dataOrigin, 'demo');
});

test('teacher demo preview refuses to submit a receipt with a real linked package', async () => {
  const booking = { _id: 'booking-demo-cross-receipt', studentId: 'student-demo', teacherId: 'teacher-demo', packageId: 'package-real', type: 'formal', status: 'confirmed', lessonLogVersion: 0, isDemo: true, dataOrigin: 'demo' };
  const documents = { teachers: [demoTeacher], users: [demoTeacherOwner, demoStudentOwner, realStudentOwner], packages: [{ ...realPackage }], bookings: [booking], lesson_log_versions: [] };
  const result = await invokeCloudFunction('teacher', {
    action: 'submitLessonLog', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    bookingId: booking._id, lessonLog: { knowledgePoints: '示例知识点', replayLink: 'https://meeting.tencent.com/dm/demo' }
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(booking.status, 'confirmed');
  assert.equal(documents.lesson_log_versions.length, 0);
});

test('teacher real preview remains read-only for receipt submission', async () => {
  const booking = { _id: 'booking-real-receipt', studentId: 'student-real', teacherId: 'teacher-real', packageId: 'package-real', type: 'formal', status: 'confirmed', lessonLogVersion: 0, isDemo: false, dataOrigin: 'real' };
  const documents = { teachers: [realTeacherForLists], users: [realTeacherOwnerForLists, realStudentOwner], packages: [{ ...realPackage }], bookings: [booking], lesson_log_versions: [] };
  const result = await invokeCloudFunction('teacher', {
    action: 'submitLessonLog', previewTeacherId: 'teacher-real', dataMode: 'real',
    bookingId: booking._id, lessonLog: validLessonLog('真实知识点')
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
  assert.equal(booking.status, 'confirmed');
});


test('teacher demo preview creates a teacher-gift booking and version in demo mode and consumes only demo quota', async () => {
  const demoTeacherWithQuota = { ...demoTeacher, name: '示例教师', teacherGiftQuota: 2, teacherGiftUsed: 0, teacherGiftHistory: [] };
  const realTeacherWithQuota = { ...realTeacherForLists, teacherGiftQuota: 5, teacherGiftUsed: 0, teacherGiftHistory: [] };
  const documents = {
    teachers: [demoTeacherWithQuota, realTeacherWithQuota],
    users: [demoTeacherOwner, demoStudentOwner, realTeacherOwnerForLists, realStudentOwner],
    bookings: [],
    lesson_log_versions: []
  };
  const event = {
    action: 'createCourtesyLesson', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    studentId: 'student-demo', subject: '示例学科答疑', durationHours: 1,
    scheduledAt: '2026-12-30T10:00:00.000Z', requestId: 'demo-gift-req-001',
    lessonLog: validLessonLog('示例赠课内容')
  };
  const result = await invokeCloudFunction('teacher', event, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(demoTeacherWithQuota.teacherGiftQuota, 1);
  assert.equal(demoTeacherWithQuota.teacherGiftUsed, 1);
  assert.equal(realTeacherWithQuota.teacherGiftQuota, 5);
  assert.equal(realTeacherWithQuota.teacherGiftUsed, 0);
  assert.equal(documents.bookings[0].isDemo, true);
  assert.equal(documents.bookings[0].dataOrigin, 'demo');
  assert.equal(documents.lesson_log_versions[0].isDemo, true);
  assert.equal(documents.lesson_log_versions[0].dataOrigin, 'demo');
});

test('teacher demo courtesy request is idempotent and consumes demo gift quota once', async () => {
  const demoTeacherWithQuota = { ...demoTeacher, name: '示例教师', teacherGiftQuota: 2, teacherGiftUsed: 0, teacherGiftHistory: [] };
  const documents = { teachers: [demoTeacherWithQuota], users: [demoTeacherOwner, demoStudentOwner], bookings: [], lesson_log_versions: [] };
  const event = {
    action: 'createCourtesyLesson', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    studentId: 'student-demo', subject: '示例学科答疑', durationHours: 1,
    scheduledAt: '2026-12-30T10:00:00.000Z', requestId: 'demo-gift-idem-001',
    lessonLog: { knowledgePoints: '示例赠课内容', replayLink: 'https://meeting.tencent.com/dm/demo-gift' }
  };
  const first = await invokeCloudFunction('teacher', event, documents);
  const second = await invokeCloudFunction('teacher', event, documents);
  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, true, second.message);
  assert.equal(documents.bookings.length, 1);
  assert.equal(documents.lesson_log_versions.length, 1);
  assert.equal(demoTeacherWithQuota.teacherGiftQuota, 1);
  assert.equal(demoTeacherWithQuota.teacherGiftUsed, 1);
});

test('teacher demo courtesy request refuses a real student without consuming quota', async () => {
  const demoTeacherWithQuota = { ...demoTeacher, teacherGiftQuota: 2, teacherGiftUsed: 0, teacherGiftHistory: [] };
  const documents = { teachers: [demoTeacherWithQuota], users: [demoTeacherOwner, realStudentOwner], bookings: [], lesson_log_versions: [] };
  const result = await invokeCloudFunction('teacher', {
    action: 'createCourtesyLesson', previewTeacherId: 'teacher-demo', dataMode: 'demo',
    studentId: 'student-real', requestId: 'demo-gift-cross-001',
    lessonLog: validLessonLog('不应写入')
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(demoTeacherWithQuota.teacherGiftQuota, 2);
  assert.equal(documents.bookings.length, 0);
  assert.equal(documents.lesson_log_versions.length, 0);
});

test('teacher real preview remains read-only for courtesy lesson creation', async () => {
  const realTeacherWithQuota = { ...realTeacherForLists, teacherGiftQuota: 2, teacherGiftUsed: 0, teacherGiftHistory: [] };
  const documents = { teachers: [realTeacherWithQuota], users: [realTeacherOwnerForLists, realStudentOwner], bookings: [], lesson_log_versions: [] };
  const result = await invokeCloudFunction('teacher', {
    action: 'createCourtesyLesson', previewTeacherId: 'teacher-real', dataMode: 'real',
    studentId: 'student-real', requestId: 'real-gift-readonly-001',
    lessonLog: { knowledgePoints: '不应写入', replayLink: 'https://meeting.tencent.com/dm/no' }
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(realTeacherWithQuota.teacherGiftQuota, 2);
  assert.equal(documents.bookings.length, 0);
});


test('student demo preview reserves only demo trial quota and creates a demo booking', async () => {
  const student = { ...demoStudentOwner, trialUsedCount: 0, trialQuota: 2, trialQuotaHistory: [] };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'trial', scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(student.trialUsedCount, 1);
  assert.equal(student.trialQuota, 1);
  assert.equal(documents.bookings[0].isDemo, true);
  assert.equal(documents.bookings[0].dataOrigin, 'demo');
});

test('admin grants compensation trial quota only to the selected mode student and is idempotent', async () => {
  const demoStudent = { ...demoStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const realStudent = { ...realStudentOwner, compTrialQuota: 4, compTrialQuotaHistory: [] };
  const realBefore = JSON.parse(JSON.stringify(realStudent));
  const documents = { users: [demoStudent, realStudent] };
  const event = {
    action: 'adjustCompTrialQuota',
    dataMode: 'demo',
    studentId: demoStudent._id,
    delta: 2,
    requestId: 'comptrial-grant-demo-001'
  };

  const first = await invokeCloudFunction('admin', event, documents);
  const retry = await invokeCloudFunction('admin', event, documents);

  assert.equal(first.ok, true, first.message);
  assert.equal(first.before, 0);
  assert.equal(first.after, 2);
  assert.equal(first.alreadyApplied, false);
  assert.equal(retry.ok, true, retry.message);
  assert.equal(retry.alreadyApplied, true);
  assert.equal(demoStudent.compTrialQuota, 2);
  assert.equal(demoStudent.compTrialQuotaHistory.length, 1);
  assert.equal(demoStudent.compTrialQuotaHistory[0].action, 'admin_grant_comp_trial_quota');
  assert.equal(demoStudent.compTrialQuotaHistory[0].by, 'admin-1');
  assert.equal(demoStudent.compTrialQuotaHistory[0].dataMode, 'demo');
  assert.deepEqual(realStudent, realBefore);
});

test('admin cannot grant compensation trial quota across data modes', async () => {
  const demoStudent = { ...demoStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const before = JSON.parse(JSON.stringify(demoStudent));
  const result = await invokeCloudFunction('admin', {
    action: 'adjustCompTrialQuota', dataMode: 'real',
    studentId: demoStudent._id, delta: 1, requestId: 'comptrial-cross-mode-001'
  }, { users: [demoStudent] });
  assert.equal(result.ok, false);
  assert.match(result.message, /不属于当前数据模式/);
  assert.deepEqual(demoStudent, before);
});

test('student demo teacher detail exposes only the selected demo compensation trial balance', async () => {
  const student = { ...demoStudentOwner, compTrialQuota: 3 };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const result = await invokeCloudFunction('student', {
    action: 'getTeacherDetail', previewStudentId: student._id, dataMode: 'demo', teacherId: teacher._id
  }, { users: [student, demoTeacherOwner], teachers: [teacher], packages: [] });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.quota.compTrialQuota, 3);
});

test('student demo preview reserves compensation trial quota and creates a demo booking', async () => {
  const student = { ...demoStudentOwner, compTrialQuota: 2, compTrialQuotaHistory: [] };
  const realStudent = { ...realStudentOwner, compTrialQuota: 3, compTrialQuotaHistory: [] };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const documents = { users: [student, realStudent, demoTeacherOwner], teachers: [teacher], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'comp_trial', scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(student.compTrialQuota, 1);
  assert.equal(student.compTrialQuotaHistory.at(-1).action, 'student_reserve_comp_trial');
  assert.equal(student.compTrialQuotaHistory.at(-1).dataMode, 'demo');
  assert.equal(documents.bookings[0].type, 'comp_trial');
  assert.equal(documents.bookings[0].lessonTag, 'comp_trial');
  assert.equal(documents.bookings[0].isDemo, true);
  assert.equal(documents.bookings[0].dataOrigin, 'demo');
  assert.equal(documents.bookings[0].operationHistory[0].dataMode, 'demo');
  assert.equal(realStudent.compTrialQuota, 3);
  assert.equal(realStudent.compTrialQuotaHistory.length, 0);
});

test('student demo preview cannot reserve compensation trial without quota', async () => {
  const student = { ...demoStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'comp_trial', scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /没有可用的补偿试课次数/);
  assert.equal(student.compTrialQuota, 0);
  assert.equal(documents.bookings.length, 0);
});

test('student demo preview reserves only demo management gift quota', async () => {
  const student = { ...demoStudentOwner, managementGiftQuota: 1, managementGiftHistory: [] };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'management_gift', scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(student.managementGiftQuota, 0);
  assert.equal(documents.bookings[0].isDemo, true);
  assert.equal(documents.bookings[0].dataOrigin, 'demo');
});

test('student demo preview reserves a demo formal package and rejects a real package', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher, name: '示例教师', auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const demoPkg = { _id: 'package-demo-formal', studentId: student._id, teacherId: teacher._id, status: 'active', subject: '数学', remainingLessons: 2, pendingLessons: 0, isDemo: true, dataOrigin: 'demo' };
  const realPkg = { _id: 'package-real-formal', studentId: student._id, teacherId: teacher._id, status: 'active', subject: '数学', remainingLessons: 2, pendingLessons: 0, isDemo: false, dataOrigin: 'real' };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], packages: [demoPkg], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'formal', packageId: demoPkg._id, scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(demoPkg.remainingLessons, 1);
  assert.equal(demoPkg.pendingLessons, 1);
  assert.equal(documents.bookings[0].isDemo, true);

  documents.packages.push(realPkg);
  const crossMode = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'demo',
    teacherId: teacher._id, subject: '数学', type: 'formal', packageId: realPkg._id, scheduledAt: '2026-12-30T11:00:00.000Z'
  }, documents);
  assert.equal(crossMode.ok, false);
  assert.equal(realPkg.remainingLessons, 2);
  assert.equal(realPkg.pendingLessons, 0);
});

test('student real preview remains read-only for booking creation', async () => {
  const student = { ...realStudentOwner };
  const teacher = { ...realTeacherForLists, auditStatus: 'approved', isBlacklisted: false, dispatchPaused: false };
  const documents = { users: [student, realTeacherOwnerForLists], teachers: [teacher], bookings: [] };
  const result = await invokeCloudFunction('student', {
    action: 'createBooking', previewStudentId: student._id, dataMode: 'real',
    teacherId: teacher._id, subject: '数学', type: 'trial', scheduledAt: '2026-12-30T10:00:00.000Z'
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /不支持代提交学员操作/);
  assert.equal(documents.bookings.length, 0);
});


test('student demo preview cancellation restores only the demo formal package credit', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher };
  const pkg = { _id: 'package-demo-cancel', studentId: student._id, teacherId: teacher._id, status: 'active', remainingLessons: 0, pendingLessons: 1, noShowLessons: 0, isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const booking = { _id: 'booking-demo-cancel-formal', studentId: student._id, teacherId: teacher._id, packageId: pkg._id, type: 'formal', status: 'pending_teacher', scheduledAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], packages: [pkg], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id, reason: '示例取消'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(booking.status, 'cancelled');
  assert.equal(pkg.remainingLessons, 1);
  assert.equal(pkg.pendingLessons, 0);
});

test('student demo preview late formal cancellation records no-show without returning the lesson', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher };
  const pkg = { _id: 'package-demo-noshow', studentId: student._id, teacherId: teacher._id, status: 'active', remainingLessons: 0, pendingLessons: 1, noShowLessons: 0, isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const booking = { _id: 'booking-demo-noshow', studentId: student._id, teacherId: teacher._id, packageId: pkg._id, type: 'formal', status: 'confirmed', scheduledAt: new Date(Date.now() - 3 * 3600000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], packages: [pkg], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id, reason: '示例爽约'
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(booking.status, 'no_show');
  assert.equal(pkg.remainingLessons, 0);
  assert.equal(pkg.pendingLessons, 0);
  assert.equal(pkg.noShowLessons, 1);
});

test('student demo preview cancellation restores only demo trial quota', async () => {
  const student = { ...demoStudentOwner, trialUsedCount: 1, trialQuota: 0, trialQuotaHistory: [] };
  const booking = { _id: 'booking-demo-cancel-trial', studentId: student._id, teacherId: 'teacher-demo', packageId: '', type: 'trial', status: 'pending_teacher', scheduledAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [demoTeacher], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(student.trialUsedCount, 0);
  assert.equal(student.trialQuota, 1);
  assert.equal(booking.status, 'cancelled');
});

test('student demo preview cancellation restores compensation-trial quota only on the demo student', async () => {
  const student = { ...demoStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const realStudentCopy = { ...realStudentOwner, compTrialQuota: 0, compTrialQuotaHistory: [] };
  const booking = {
    _id: 'booking-demo-cancel-comp-trial', studentId: student._id, teacherId: 'teacher-demo',
    packageId: '', type: 'comp_trial', status: 'pending_teacher',
    scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    isDemo: true, dataOrigin: 'demo', operationHistory: []
  };
  const documents = { users: [student, realStudentCopy, demoTeacherOwner], teachers: [demoTeacher], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);

  assert.equal(result.ok, true, result.message);
  assert.equal(student.compTrialQuota, 1);
  assert.equal(student.compTrialQuotaHistory.at(-1).action, 'student_cancel_comp_trial');
  assert.equal(student.compTrialQuotaHistory.at(-1).dataMode, 'demo');
  assert.equal(booking.status, 'cancelled');
  assert.equal(booking.operationHistory.at(-1).dataMode, 'demo');
  assert.equal(realStudentCopy.compTrialQuota, 0);
  assert.equal(realStudentCopy.compTrialQuotaHistory.length, 0);
});

test('student demo preview cancellation restores only demo management gift quota', async () => {
  const student = { ...demoStudentOwner, managementGiftQuota: 0, managementGiftHistory: [] };
  const booking = { _id: 'booking-demo-cancel-gift', studentId: student._id, teacherId: 'teacher-demo', packageId: '', type: 'management_gift', status: 'confirmed', scheduledAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [demoTeacher], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(student.managementGiftQuota, 1);
  assert.equal(booking.status, 'cancelled');
});

test('student demo preview refuses to cancel a demo formal booking linked to a real package', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher };
  const pkg = { ...realPackage, studentId: student._id, teacherId: teacher._id, remainingLessons: 0, pendingLessons: 1 };
  const booking = { _id: 'booking-demo-cross-cancel', studentId: student._id, teacherId: teacher._id, packageId: pkg._id, type: 'formal', status: 'pending_teacher', scheduledAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], packages: [pkg], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(booking.status, 'pending_teacher');
  assert.equal(pkg.remainingLessons, 0);
  assert.equal(pkg.pendingLessons, 1);
});

test('student real preview remains read-only for booking cancellation', async () => {
  const student = { ...realStudentOwner };
  const teacher = { ...realTeacherForLists };
  const booking = { _id: 'booking-real-cancel-readonly', studentId: student._id, teacherId: teacher._id, packageId: '', type: 'trial', status: 'pending_teacher', isDemo: false, dataOrigin: 'real' };
  const documents = { users: [student, realTeacherOwnerForLists], teachers: [teacher], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'cancelBooking', previewStudentId: student._id, dataMode: 'real', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, false);
  assert.match(result.message, /Preview is read-only/);
  assert.equal(booking.status, 'pending_teacher');
});


test('student demo preview confirms a demo formal booking and updates only its demo package', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher };
  const pkg = { _id: 'package-demo-confirm', studentId: student._id, teacherId: teacher._id, status: 'active', remainingLessons: 0, pendingLessons: 1, usedLessons: 0, isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const booking = { _id: 'booking-demo-confirm', studentId: student._id, teacherId: teacher._id, packageId: pkg._id, type: 'formal', status: 'pending_parent_confirm', releasedAt: new Date().toISOString(), parentDeadlineAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const realPkg = { _id: 'package-real-untouched', studentId: 'student-real', teacherId: 'teacher-real', status: 'active', remainingLessons: 0, pendingLessons: 1, usedLessons: 0, isDemo: false, dataOrigin: 'real', operationHistory: [] };
  const realBooking = { _id: 'booking-real-untouched', studentId: 'student-real', teacherId: 'teacher-real', packageId: realPkg._id, type: 'formal', status: 'pending_parent_confirm', releasedAt: new Date().toISOString(), parentDeadlineAt: new Date(Date.now() + 86400000).toISOString(), isDemo: false, dataOrigin: 'real', operationHistory: [] };
  const realStudent = { _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' };
  const realTeacher = { _id: 'teacher-real', userId: 'teacher-user-real', isDemo: false, dataOrigin: 'real' };
  const realOwner = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-real', isDemo: false, dataOrigin: 'real' };
  const documents = {
    users: [student, demoTeacherOwner, realStudent, realOwner],
    teachers: [teacher, realTeacher],
    packages: [pkg, realPkg],
    bookings: [booking, realBooking]
  };
  const result = await invokeCloudFunction('student', {
    action: 'confirmLesson', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, true, result.message);
  assert.equal(booking.status, 'completed');
  assert.equal(pkg.pendingLessons, 0);
  assert.equal(pkg.usedLessons, 1);
  assert.equal(realBooking.status, 'pending_parent_confirm');
  assert.equal(realPkg.pendingLessons, 1);
  assert.equal(realPkg.usedLessons, 0);
});

test('student demo preview refuses to confirm a demo booking linked to a real package', async () => {
  const student = { ...demoStudentOwner };
  const teacher = { ...demoTeacher };
  const pkg = { ...realPackage, studentId: student._id, teacherId: teacher._id, pendingLessons: 1, usedLessons: 0 };
  const booking = { _id: 'booking-demo-confirm-cross-mode', studentId: student._id, teacherId: teacher._id, packageId: pkg._id, type: 'formal', status: 'pending_parent_confirm', releasedAt: new Date().toISOString(), parentDeadlineAt: new Date(Date.now() + 86400000).toISOString(), isDemo: true, dataOrigin: 'demo', operationHistory: [] };
  const documents = { users: [student, demoTeacherOwner], teachers: [teacher], packages: [pkg], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'confirmLesson', previewStudentId: student._id, dataMode: 'demo', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(booking.status, 'pending_parent_confirm');
  assert.equal(pkg.pendingLessons, 1);
  assert.equal(pkg.usedLessons, 0);
});

test('student real preview remains read-only for lesson confirmation', async () => {
  const student = { ...realStudentOwner };
  const teacher = { ...realTeacherForLists };
  const booking = { _id: 'booking-real-confirm-readonly', studentId: student._id, teacherId: teacher._id, packageId: '', type: 'trial', status: 'pending_parent_confirm', releasedAt: new Date().toISOString(), parentDeadlineAt: new Date(Date.now() + 86400000).toISOString(), isDemo: false, dataOrigin: 'real', operationHistory: [] };
  const documents = { users: [student, realTeacherOwnerForLists], teachers: [teacher], bookings: [booking] };
  const result = await invokeCloudFunction('student', {
    action: 'confirmLesson', previewStudentId: student._id, dataMode: 'real', bookingId: booking._id
  }, documents);
  assert.equal(result.ok, false);
  assert.equal(booking.status, 'pending_parent_confirm');
});
