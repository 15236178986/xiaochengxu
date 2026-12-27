const test = require('node:test');
const assert = require('node:assert/strict');
const demoData = require('../cloudfunctions/admin/demoData');

function fakeDb({ rows = {}, failReads = [], failUpdates = [] } = {}) {
  const removed = [];
  const updated = [];
  return {
    removed,
    updated,
    collection(name) {
      let filter = {};
      return {
        where(value) { filter = value || {}; return this; },
        skip() { return this; },
        limit() { return this; },
        async get() {
          if (failReads.includes(name)) throw new Error(`read failed: ${name}`);
          const data = (rows[name] || []).filter(row => Object.entries(filter).every(([key, value]) => row[key] === value));
          return { data };
        },
        doc(id) {
          return {
            async get() {
              if (failReads.includes(`${name}:${id}`)) throw new Error(`read failed: ${name}:${id}`);
              const row = (rows[name] || []).find(x => x._id === id);
              return { data: row || null };
            },
            async update(payload) {
              if (failUpdates.includes(`${name}:${id}`)) throw new Error(`update failed: ${name}:${id}`);
              updated.push({ name, id, payload });
            },
            async remove() { removed.push({ name, id }); }
          };
        }
      };
    }
  };
}

test('demo listing fails closed when any collection cannot be read', async () => {
  const db = fakeDb({ failReads: ['teachers'] });
  await assert.rejects(() => demoData.list(db), /read failed: teachers/);
});

test('demo cleanup performs no deletion when any collection scan fails', async () => {
  const db = fakeDb({
    rows: { users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }] },
    failReads: ['bookings']
  });
  await assert.rejects(() => demoData.deleteAll(db, 'admin-openid'), /read failed: bookings/);
  assert.deepEqual(db.removed, []);
});

test('known demo tagging reports failure instead of claiming success', async () => {
  const db = fakeDb({
    rows: { users: [{ _id: 'user_student_001', _openid: 'student-openid' }] },
    failUpdates: ['users:user_student_001']
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('users/user_student_001')));
});

test('demo cleanup preview reports planned deletions without mutating data', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      teachers: [{ _id: 'demo-teacher', isDemo: true }],
      packages: [{ _id: 'demo-package', studentId: 'demo-user', teacherId: 'demo-teacher', isDemo: true }],
      bookings: [{ _id: 'demo-booking', studentId: 'demo-user', teacherId: 'demo-teacher', packageId: 'demo-package', isDemo: true }],
      invite_codes: [{ _id: 'demo-code', isDemo: true }],
      teacher_internal: [{ _id: 'demo-internal', teacherId: 'demo-teacher', isDemo: true }],
      lesson_log_versions: [{ _id: 'demo-version', bookingId: 'demo-booking', isDemo: true, dataOrigin: 'demo' }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.ok, true);
  assert.equal(result.blocked, false);
  assert.deepEqual(result.summary, {
    users: 1, teachers: 1, packages: 1, bookings: 1,
    invite_codes: 1, teacher_internal: 1, lesson_log_versions: 1
  });
  assert.deepEqual(db.removed, []);
});

test('demo cleanup preview blocks real records linked to demo identities', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      bookings: [{ _id: 'real-booking', studentId: 'demo-user', isDemo: false }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.ok, true);
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('真实课程')));
  assert.deepEqual(db.removed, []);
});

test('demo cleanup refuses linked real records and leaves every collection untouched', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      bookings: [{ _id: 'real-booking', studentId: 'demo-user', isDemo: false }]
    }
  });
  const result = await demoData.deleteAll(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.equal(result.blocked, true);
  assert.deepEqual(db.removed, []);
});


test('demo cleanup blocks an unmarked teacher profile linked to a demo user', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      teachers: [{ _id: 'teacher-linked-to-demo', userId: 'demo-user', isDemo: false }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('教师档案')));
  assert.deepEqual(db.removed, []);
});


test('demo cleanup blocks a demo invite code already used by a real account', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'real-user', _openid: 'real-openid', isDemo: false }],
      invite_codes: [{ _id: 'demo-code-used-by-real', usedByOpenid: 'real-openid', isDemo: true }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('邀请码')));
  assert.deepEqual(db.removed, []);
});

test('demo cleanup blocks demo internal records linked to real teachers', async () => {
  const db = fakeDb({
    rows: {
      teachers: [{ _id: 'real-teacher', userId: 'real-user', isDemo: false }],
      teacher_internal: [{ _id: 'demo-internal', teacherId: 'real-teacher', isDemo: true }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('内部档案')));
  assert.deepEqual(db.removed, []);
});

test('known demo tagging refuses to overwrite explicit real-data markers', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'user_student_001', _openid: 'real-openid', role: 'student', isDemo: false, dataOrigin: 'real' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('明确标记为真实数据')));
  assert.deepEqual(db.updated, []);
});


test('demo cleanup blocks explicitly real lesson-log versions linked to demo bookings', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      bookings: [{ _id: 'demo-booking', studentId: 'demo-user', isDemo: true }],
      lesson_log_versions: [{ _id: 'real-version', bookingId: 'demo-booking', isDemo: false, dataOrigin: 'real' }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('真实回执版本')));
  assert.deepEqual(db.removed, []);
});

test('known demo tagging reports missing seed IDs instead of silently skipping them', async () => {
  const db = fakeDb({ rows: {} });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('users/user_student_001') && x.includes('不存在')));
  assert.deepEqual(db.updated, []);
});


test('demo cleanup blocks unmarked lesson-log versions linked to demo bookings', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'demo-user', _openid: 'demo-openid', isDemo: true }],
      bookings: [{ _id: 'demo-booking', studentId: 'demo-user', isDemo: true }],
      lesson_log_versions: [{ _id: 'unmarked-version', bookingId: 'demo-booking' }]
    }
  });
  const result = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(result.blocked, true);
  assert.ok(result.blockers.some(x => x.includes('未明确标记为示例')));
  assert.deepEqual(db.removed, []);
});

test('verified package linked to known demo student and teacher is included in exact seed tagging', async () => {
  const db = fakeDb({
    rows: {
      users: [
        { _id: 'user_student_001', role: 'student', isDemo: true, dataOrigin: 'demo' },
        { _id: 'user_teacher_001', role: 'teacher', teacherId: 'teacher_001', isDemo: true, dataOrigin: 'demo' }
      ],
      teachers: [{ _id: 'teacher_001', userId: 'user_teacher_001', isDemo: true, dataOrigin: 'demo' }],
      packages: [{
        _id: '7a5dc1ed6b2f84300097796a3bfa1e8c',
        studentId: 'user_student_001',
        teacherId: 'teacher_001',
        status: 'active'
      }]
    }
  });
  await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.ok(db.updated.some(item =>
    item.name === 'packages' &&
    item.id === '7a5dc1ed6b2f84300097796a3bfa1e8c' &&
    item.payload.data.isDemo === true &&
    item.payload.data.dataOrigin === 'demo'
  ));
});

test('known demo tagging refuses to mark a package linked to an explicitly real student', async () => {
  const db = fakeDb({
    rows: {
      users: [
        { _id: 'user_student_001', _openid: 'real-openid', role: 'student', isDemo: false, dataOrigin: 'real' },
        { _id: 'user_teacher_001', _openid: 'demo-teacher-openid', role: 'teacher' }
      ],
      teachers: [{ _id: 'teacher_001', userId: 'user_teacher_001' }],
      packages: [{ _id: '7a5dc1ed6b2f84300097796a3bfa1e8c', studentId: 'user_student_001', teacherId: 'teacher_001' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.equal(db.updated.some(item => item.name === 'packages' && item.id === '7a5dc1ed6b2f84300097796a3bfa1e8c'), false);
});

test('known demo tagging refuses to mark an invite code used by a real account', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'real-user', _openid: 'real-openid', role: 'teacher', isDemo: false, dataOrigin: 'real' }],
      invite_codes: [{ _id: 'code_demo_002', usedByOpenid: 'real-openid', status: 'used' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.equal(db.updated.some(item => item.name === 'invite_codes' && item.id === 'code_demo_002'), false);
});

test('explicit real-data markers take precedence over contradictory demo flags', () => {
  assert.equal(demoData.isDemo({ isDemo: true, dataOrigin: 'real' }), false);
  assert.equal(demoData.isDemo({ isDemo: false, dataOrigin: 'demo' }), false);
  assert.equal(demoData.isDemo({ isDemo: true, dataOrigin: 'demo' }), true);
});


test('known demo tagging refuses an unmarked seed student linked to a real package', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'user_student_001', _openid: 'student-openid', role: 'student' }],
      packages: [{
        _id: 'real-package',
        studentId: 'user_student_001',
        teacherId: 'real-teacher',
        isDemo: false,
        dataOrigin: 'real'
      }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.equal(
    db.updated.some(item => item.name === 'users' && item.id === 'user_student_001'),
    false,
    'a seed identity linked to a real package must not be tagged as demo'
  );
});
