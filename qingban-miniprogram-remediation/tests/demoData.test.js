const test = require('node:test');
const assert = require('node:assert/strict');
const demoData = require('../cloudfunctions/admin/demoData');
const seedUsers = require('../db-init/users.json');
const seedOpenid = id => (seedUsers.find(row => row._id === id) || {})._openid || '';

function fakeDb({ rows = {}, failReads = [], failUpdates = [], failRemoves = [], failReadsAfterRemove = [], afterRemove = null } = {}) {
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
            async remove() {
              if (failRemoves.includes(`${name}:${id}`)) {
                failReads.push(...failReadsAfterRemove);
                throw new Error(`remove failed: ${name}:${id}`);
              }
              removed.push({ name, id });
              rows[name] = (rows[name] || []).filter(row => row._id !== id);
              if (afterRemove) await afterRemove({ name, id, rows });
            }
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
        { _id: 'user_student_002', _openid: seedOpenid('user_student_002'), role: 'student', isDemo: true, dataOrigin: 'demo' },
        { _id: 'user_teacher_002', _openid: seedOpenid('user_teacher_002'), role: 'teacher', teacherId: 'teacher_002', isDemo: true, dataOrigin: 'demo' }
      ],
      teachers: [{ _id: 'teacher_002', userId: 'user_teacher_002', isDemo: true, dataOrigin: 'demo' }],
      packages: [{
        _id: 'pkg_002',
        studentId: 'user_student_002',
        teacherId: 'teacher_002',
        status: 'active'
      }]
    }
  });
  await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.ok(db.updated.some(item =>
    item.name === 'packages' &&
    item.id === 'pkg_002' &&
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
  assert.equal(db.updated.some(item => item.name === 'packages' && item.id === 'pkg_002'), false);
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


test('known demo tagging retains a seed invite code already used by a real administrator', async () => {
  const demo = (row) => ({ ...row, isDemo: true, dataOrigin: 'demo' });
  const db = fakeDb({
    rows: {
      users: [
        demo({ _id: 'user_admin_demo', _openid: seedOpenid('user_admin_demo'), role: 'admin' }),
        { _id: 'user_student_001', _openid: 'changed-real-openid', role: 'student' },
        demo({ _id: 'user_student_002', _openid: seedOpenid('user_student_002'), role: 'student' }),
        demo({ _id: 'user_teacher_001', _openid: seedOpenid('user_teacher_001'), role: 'teacher', teacherId: 'teacher_001' }),
        demo({ _id: 'user_teacher_002', _openid: seedOpenid('user_teacher_002'), role: 'teacher', teacherId: 'teacher_002' }),
        demo({ _id: 'user_teacher_003', _openid: seedOpenid('user_teacher_003'), role: 'teacher', teacherId: 'teacher_003' }),
        { _id: 'real-admin', _openid: 'real-admin-openid', role: 'admin', isDemo: false, dataOrigin: 'real', teacherId: 'real-teacher' }
      ],
      teachers: [
        demo({ _id: 'teacher_001', userId: 'user_teacher_001' }),
        demo({ _id: 'teacher_002', userId: 'user_teacher_002' }),
        demo({ _id: 'teacher_003', userId: 'user_teacher_003' }),
        { _id: 'real-teacher', userId: 'real-admin', isDemo: false, dataOrigin: 'real' }
      ],
      teacher_internal: [
        demo({ _id: 'ti_teacher_001', teacherId: 'teacher_001' }),
        demo({ _id: 'ti_teacher_002', teacherId: 'teacher_002' }),
        demo({ _id: 'ti_teacher_003', teacherId: 'teacher_003' }),
        { _id: 'real-internal', teacherId: 'real-teacher', isDemo: false, dataOrigin: 'real' }
      ],
      packages: [
        demo({ _id: 'pkg_001', studentId: 'user_student_001', teacherId: 'teacher_001' }),
        demo({ _id: 'pkg_002', studentId: 'user_student_002', teacherId: 'teacher_002' }),
        demo({ _id: '7a5dc1ed6b2f84300097796a3bfa1e8c', studentId: 'user_student_001', teacherId: 'teacher_001' })
      ],
      bookings: [
        demo({ _id: 'bkg_001', studentId: 'user_student_001', teacherId: 'teacher_001', packageId: 'pkg_001', type: 'formal' }),
        demo({ _id: 'bkg_002', studentId: 'user_student_001', teacherId: 'teacher_001', packageId: 'pkg_001', type: 'formal' }),
        demo({ _id: 'bkg_003', studentId: 'user_student_001', teacherId: 'teacher_001', packageId: '', type: 'courtesy' })
      ],
      invite_codes: [
        demo({ _id: 'code_demo_001', usedByOpenid: '' }),
        { _id: 'code_demo_002', usedByOpenid: 'real-admin-openid', status: 'used' },
        { _id: 'code_demo_003', usedByOpenid: 'changed-real-openid' }
      ]
    }
  });

  const result = await demoData.tagKnownDemoRecords(db, 'different-admin-openid');

  assert.equal(result.ok, false, JSON.stringify(result.errors));
  assert.ok(result.errors.some(message => message.includes('当前微信身份与种子身份不一致')));
  assert.equal(result.tagged.invite_codes, 1);
  assert.equal(
    db.updated.some(item => item.name === 'users' && item.id === 'user_admin_demo'),
    false,
    'administrator seed identities must remain protected from automatic tagging'
  );
  assert.equal(
    db.updated.some(item => item.name === 'invite_codes' && item.id === 'code_demo_002'),
    false,
    'an invite code already used by a real account must remain untouched'
  );
  assert.equal(
    db.updated.some(item => item.name === 'users' && item.id === 'user_student_001'),
    false,
    'a seed account with a changed WeChat identity must remain unclassified'
  );
  assert.equal(
    db.updated.some(item => item.name === 'invite_codes' && item.id === 'code_demo_003'),
    false,
    'an invite code linked to an unclassified account must remain untouched'
  );
  assert.equal(
    db.updated.some(item => item.name === 'users' && item.id === 'real-admin'),
    false,
    'the real administrator account must remain untouched'
  );
  assert.equal(
    db.updated.some(item => item.name === 'teachers' && item.id === 'real-teacher'),
    false,
    'the real administrator-linked teacher profile must remain untouched'
  );
  assert.equal(
    db.updated.some(item => item.name === 'teacher_internal' && item.id === 'real-internal'),
    false,
    'the real administrator-linked internal profile must remain untouched'
  );
});

test('admin-linked teacher profiles are excluded from operational teacher and course statistics', () => {
  const result = demoData.filterOperationalData({
    users: [
      { _id: 'admin-user', role: 'admin', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'teacher-user', role: 'teacher', teacherId: 'real-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'student-user', role: 'student', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [
      { _id: 'admin-teacher', userId: 'admin-user', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-teacher', userId: 'teacher-user', isDemo: false, dataOrigin: 'real' }
    ],
    packages: [
      { _id: 'admin-package', teacherId: 'admin-teacher', studentId: 'student-user', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-package', teacherId: 'real-teacher', studentId: 'student-user', isDemo: false, dataOrigin: 'real' }
    ],
    bookings: [
      { _id: 'admin-booking', teacherId: 'admin-teacher', studentId: 'student-user', packageId: 'admin-package', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-booking', teacherId: 'real-teacher', studentId: 'student-user', packageId: 'real-package', isDemo: false, dataOrigin: 'real' }
    ],
    internals: [
      { _id: 'admin-internal', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-internal', teacherId: 'real-teacher', isDemo: false, dataOrigin: 'real' }
    ]
  });

  assert.deepEqual(result.teachers.map(row => row._id), ['real-teacher']);
  assert.deepEqual(result.packages.map(row => row._id), ['real-package']);
  assert.deepEqual(result.bookings.map(row => row._id), ['real-booking']);
  assert.deepEqual(result.internals.map(row => row._id), ['real-internal']);
  assert.equal(result.users.some(row => row._id === 'admin-user'), true, 'admin account remains intact');
});


test('demo cleanup never deletes administrator accounts or their linked teacher profiles', async () => {
  const db = fakeDb({
    rows: {
      users: [
        { _id: 'admin-user', _openid: 'admin-openid', role: 'admin', teacherId: 'admin-teacher', isDemo: true, dataOrigin: 'demo' },
        { _id: 'demo-student', _openid: 'demo-student-openid', role: 'student', isDemo: true, dataOrigin: 'demo' }
      ],
      teachers: [
        { _id: 'admin-teacher', userId: 'admin-user', isDemo: true, dataOrigin: 'demo' },
        { _id: 'demo-teacher', userId: 'demo-student', isDemo: true, dataOrigin: 'demo' }
      ],
      packages: [{ _id: 'admin-package', studentId: 'demo-student', teacherId: 'admin-teacher', isDemo: true, dataOrigin: 'demo' }],
      bookings: [{ _id: 'admin-booking', studentId: 'demo-student', teacherId: 'admin-teacher', packageId: 'admin-package', isDemo: true, dataOrigin: 'demo' }],
      teacher_internal: [{ _id: 'admin-internal', teacherId: 'admin-teacher', isDemo: true, dataOrigin: 'demo' }]
    }
  });

  const preview = await demoData.previewDelete(db, 'admin-openid');
  assert.equal(preview.blocked, true);
  assert.ok(preview.blockers.some(item => item.includes('管理员账号')));
  assert.ok(preview.blockers.some(item => item.includes('管理员关联教师档案')));
  assert.deepEqual(db.removed, []);

  const result = await demoData.deleteAll(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.equal(result.blocked, true);
  assert.deepEqual(db.removed, []);
});


test('known seed administrator is marked as demo but remains protected from deletion', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'user_admin_demo', _openid: seedOpenid('user_admin_demo'), role: 'admin' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'current-admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(message => message.includes('已知种子记录不存在')));
  assert.equal(db.updated.some(item => item.name === 'users' && item.id === 'user_admin_demo'), false);
  const preview = await demoData.previewDelete(db, 'current-admin-openid');
  assert.equal(preview.blocked, false);
  assert.equal(preview.summary.users, 0);
  assert.deepEqual(db.removed, []);
});


function completeDemoCleanupFixture() {
  const demo = row => ({ ...row, isDemo: true, dataOrigin: 'demo' });
  return {
    users: [demo({ _id: 'demo-user', _openid: 'demo-openid', role: 'student' })],
    teachers: [demo({ _id: 'demo-teacher', userId: 'demo-user' })],
    packages: [demo({ _id: 'demo-package', studentId: 'demo-user', teacherId: 'demo-teacher' })],
    bookings: [demo({ _id: 'demo-booking', studentId: 'demo-user', teacherId: 'demo-teacher', packageId: 'demo-package', type: 'formal' })],
    invite_codes: [demo({ _id: 'demo-code' })],
    teacher_internal: [demo({ _id: 'demo-internal', teacherId: 'demo-teacher' })],
    lesson_log_versions: [demo({ _id: 'demo-version', bookingId: 'demo-booking' })]
  };
}

test('demo cleanup reports partial deletion and stops after first remove failure', async () => {
  const db = fakeDb({
    rows: completeDemoCleanupFixture(),
    failRemoves: ['teachers:demo-teacher']
  });

  const result = await demoData.deleteAll(db, 'admin-openid');

  assert.equal(result.ok, false);
  assert.equal(result.partial, true);
  assert.deepEqual(result.deleted, {
    users: 0, teachers: 0, packages: 1, bookings: 1,
    invite_codes: 1, teacher_internal: 1, lesson_log_versions: 1
  });
  assert.deepEqual(result.failed, {
    collection: 'teachers',
    id: 'demo-teacher',
    message: 'remove failed: teachers:demo-teacher'
  });
  assert.deepEqual(result.remaining, {
    users: 1, teachers: 1, packages: 0, bookings: 0,
    invite_codes: 0, teacher_internal: 0, lesson_log_versions: 0
  });
  assert.equal(db.removed.some(item => item.name === 'users' || item.name === 'teachers'), false);
});

test('demo cleanup reports unknown remaining counts when post-failure rescan fails', async () => {
  const db = fakeDb({
    rows: completeDemoCleanupFixture(),
    failRemoves: ['teachers:demo-teacher'],
    failReadsAfterRemove: ['users']
  });

  const result = await demoData.deleteAll(db, 'admin-openid');

  assert.equal(result.ok, false);
  assert.equal(result.partial, true);
  assert.equal(result.remaining, null);
  assert.match(result.remainingError, /read failed: users/);
  assert.equal(result.failed.collection, 'teachers');
  assert.equal(db.removed.some(item => item.name === 'users'), false);
});


test('demo cleanup does not claim complete when new demo data appears during deletion', async () => {
  const rows = completeDemoCleanupFixture();
  let injected = false;
  const db = fakeDb({
    rows,
    afterRemove: async ({ name, rows: currentRows }) => {
      if (name === 'users' && !injected) {
        injected = true;
        currentRows.users.push({
          _id: 'late-demo-user',
          _openid: 'late-demo-openid',
          role: 'student',
          isDemo: true,
          dataOrigin: 'demo'
        });
      }
    }
  });

  const result = await demoData.deleteAll(db, 'admin-openid');

  assert.equal(result.ok, false);
  assert.equal(result.partial, true);
  assert.equal(result.remaining.users, 1);
  assert.equal(result.remaining.teachers, 0);
  assert.equal(result.failed, null);
});


test('demo cleanup is not labeled partial when the first deletion fails before any record is removed', async () => {
  const db = fakeDb({
    rows: completeDemoCleanupFixture(),
    failRemoves: ['lesson_log_versions:demo-version']
  });

  const result = await demoData.deleteAll(db, 'admin-openid');

  assert.equal(result.ok, false);
  assert.equal(result.partial, false);
  assert.deepEqual(result.deleted, {
    users: 0, teachers: 0, packages: 0, bookings: 0,
    invite_codes: 0, teacher_internal: 0, lesson_log_versions: 0
  });
  assert.equal(result.failed.collection, 'lesson_log_versions');
  assert.equal(result.failed.id, 'demo-version');
  assert.doesNotMatch(result.message, /部分完成/);
  assert.deepEqual(db.removed, []);
});
