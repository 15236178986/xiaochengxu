const test = require('node:test');
const assert = require('node:assert/strict');
const demoData = require('../cloudfunctions/admin/demoData');

function fakeDb({ rows = {}, failReads = [], failUpdates = [] } = {}) {
  const state = Object.fromEntries(Object.entries(rows).map(([name, items]) => [name, items.map(row => ({ ...row }))]));
  const removed = [];
  const updated = [];
  const makeCollection = (name, target, updateSink, removeSink) => {
    let filter = {};
    let offset = 0;
    let pageSize = 1000;
    return {
      where(value) { filter = value || {}; return this; },
      skip(value) { offset = Number(value || 0); return this; },
      limit(value) { pageSize = Number(value || 1000); return this; },
      async get() {
        if (failReads.includes(name)) throw new Error(`read failed: ${name}`);
        const data = (target[name] || []).filter(row => Object.entries(filter).every(([key, value]) => row[key] === value));
        return { data: data.slice(offset, offset + pageSize) };
      },
      doc(id) {
        return {
          async get() {
            if (failReads.includes(`${name}:${id}`)) throw new Error(`read failed: ${name}:${id}`);
            const row = (target[name] || []).find(x => x._id === id);
            return { data: row || null };
          },
          async update(payload) {
            if (failUpdates.includes(`${name}:${id}`)) throw new Error(`update failed: ${name}:${id}`);
            const row = (target[name] || []).find(x => x._id === id);
            if (!row) throw new Error(`missing row: ${name}:${id}`);
            Object.assign(row, payload.data || {});
            updateSink.push({ name, id, payload });
          },
          async remove() {
            removeSink.push({ name, id });
            target[name] = (target[name] || []).filter(x => x._id !== id);
          }
        };
      }
    };
  };
  const db = {
    removed,
    updated,
    collection(name) { return makeCollection(name, state, updated, removed); },
    async runTransaction(callback) {
      const snapshot = Object.fromEntries(Object.entries(state).map(([name, items]) => [name, items.map(row => ({ ...row }))]));
      const stagedUpdates = [];
      const stagedRemovals = [];
      const tx = { collection(name) { return makeCollection(name, snapshot, stagedUpdates, stagedRemovals); } };
      const result = await callback(tx);
      for (const item of stagedUpdates) {
        const row = (state[item.name] || []).find(x => x._id === item.id);
        if (row) Object.assign(row, item.payload.data || {});
        updated.push(item);
      }
      for (const item of stagedRemovals) {
        state[item.name] = (state[item.name] || []).filter(x => x._id !== item.id);
        removed.push(item);
      }
      return result;
    }
  };
  return db;
}
function completeSeedRows() {
  const demo = row => ({ ...row, isDemo: true, dataOrigin: 'demo' });
  return {
    users: [
      demo({ _id: 'user_admin_demo', _openid: 'seed-admin-openid', role: 'admin' }),
      demo({ _id: 'user_student_001', _openid: 'demo_openid_student_001', role: 'student' }),
      demo({ _id: 'user_student_002', _openid: 'demo_openid_student_002', role: 'student' }),
      demo({ _id: 'user_teacher_001', _openid: 'demo_openid_teacher_001', role: 'teacher', teacherId: 'teacher_001' }),
      demo({ _id: 'user_teacher_002', _openid: 'demo_openid_teacher_002', role: 'teacher', teacherId: 'teacher_002' }),
      demo({ _id: 'user_teacher_003', _openid: 'demo_openid_teacher_003', role: 'teacher', teacherId: 'teacher_003' })
    ],
    teachers: [
      demo({ _id: 'teacher_001', userId: 'user_teacher_001' }),
      demo({ _id: 'teacher_002', userId: 'user_teacher_002' }),
      demo({ _id: 'teacher_003', userId: 'user_teacher_003' })
    ],
    packages: [
      demo({ _id: 'pkg_001', studentId: 'user_student_001', teacherId: 'teacher_001', status: 'active' }),
      demo({ _id: 'pkg_002', studentId: 'user_student_002', teacherId: 'teacher_002', status: 'active' }),
      demo({ _id: '7a5dc1ed6b2f84300097796a3bfa1e8c', studentId: 'user_student_001', teacherId: 'teacher_001', status: 'active' })
    ],
    bookings: [
      demo({ _id: 'bkg_001', studentId: 'user_student_001', teacherId: 'teacher_001', packageId: 'pkg_001', type: 'formal' }),
      demo({ _id: 'bkg_002', studentId: 'user_student_002', teacherId: 'teacher_002', packageId: 'pkg_002', type: 'formal' }),
      demo({ _id: 'bkg_003', studentId: 'user_student_001', teacherId: 'teacher_001', packageId: '', type: 'courtesy' })
    ],
    invite_codes: [
      demo({ _id: 'code_demo_001', usedByOpenid: '' }),
      demo({ _id: 'code_demo_003', usedByOpenid: 'demo_openid_student_001' })
    ],
    teacher_internal: [
      demo({ _id: 'ti_teacher_001', teacherId: 'teacher_001' }),
      demo({ _id: 'ti_teacher_002', teacherId: 'teacher_002' }),
      demo({ _id: 'ti_teacher_003', teacherId: 'teacher_003' })
    ],
    lesson_log_versions: []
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

test('known demo tagging reports failure and commits no partial updates when a write fails', async () => {
  const db = fakeDb({
    rows: completeSeedRows(),
    failUpdates: ['users:user_student_001']
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('users/user_student_001')));
  assert.deepEqual(db.updated, [], 'a failed transaction must not commit earlier demo markers');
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

test('known demo tagging performs no partial writes when preflight finds missing seed IDs', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'user_student_001', _openid: 'seed-student-openid', role: 'student' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('teachers/teacher_001') && x.includes('不存在')));
  assert.deepEqual(db.updated, [], 'preflight errors must prevent every write');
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
  const db = fakeDb({ rows: completeSeedRows() });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(db.updated.some(item =>
    item.name === 'packages' &&
    item.id === '7a5dc1ed6b2f84300097796a3bfa1e8c' &&
    item.payload.data.isDemo === true &&
    item.payload.data.dataOrigin === 'demo'
  ));
});

test('known demo tagging refuses to mark a package linked to an explicitly real student', async () => {
  const rows = completeSeedRows();
  const student = rows.users.find(row => row._id === 'user_student_001');
  student.isDemo = false;
  student.dataOrigin = 'real';
  const db = fakeDb({ rows });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('user_student_001') && x.includes('真实数据')));
  assert.equal(db.updated.some(item => item.name === 'packages' && item.id === '7a5dc1ed6b2f84300097796a3bfa1e8c'), false);
});

test('known demo tagging refuses to mark a known invite code used by a real account', async () => {
  const rows = completeSeedRows();
  rows.users.push({ _id: 'real-user', _openid: 'real-openid', role: 'teacher', isDemo: false, dataOrigin: 'real' });
  const code = rows.invite_codes.find(row => row._id === 'code_demo_003');
  code.usedByOpenid = 'real-openid';
  code.status = 'used';
  const db = fakeDb({ rows });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('code_demo_003')));
  assert.equal(db.updated.some(item => item.name === 'invite_codes' && item.id === 'code_demo_003'), false);
});

test('explicit real-data markers take precedence over contradictory demo flags', () => {
  assert.equal(demoData.isDemo({ isDemo: true, dataOrigin: 'real' }), false);
  assert.equal(demoData.isDemo({ isDemo: false, dataOrigin: 'demo' }), false);
  assert.equal(demoData.isDemo({ isDemo: true, dataOrigin: 'demo' }), true);
});


test('known demo tagging refuses an unmarked seed student linked to a real package', async () => {
  const rows = completeSeedRows();
  const student = rows.users.find(row => row._id === 'user_student_001');
  delete student.isDemo;
  delete student.dataOrigin;
  const pkg = rows.packages.find(row => row._id === '7a5dc1ed6b2f84300097796a3bfa1e8c');
  pkg.isDemo = false;
  pkg.dataOrigin = 'real';
  const db = fakeDb({ rows });
  const result = await demoData.tagKnownDemoRecords(db, 'admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes('user_student_001') || x.includes('7a5dc1ed6b2f84300097796a3bfa1e8c')));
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
        demo({ _id: 'user_admin_demo', _openid: 'seed-admin-openid', role: 'admin' }),
        demo({ _id: 'user_student_001', _openid: 'demo_openid_student_001', role: 'student' }),
        demo({ _id: 'user_student_002', _openid: 'demo_openid_student_002', role: 'student' }),
        demo({ _id: 'user_teacher_001', _openid: 'demo_openid_teacher_001', role: 'teacher', teacherId: 'teacher_001' }),
        demo({ _id: 'user_teacher_002', _openid: 'demo_openid_teacher_002', role: 'teacher', teacherId: 'teacher_002' }),
        demo({ _id: 'user_teacher_003', _openid: 'demo_openid_teacher_003', role: 'teacher', teacherId: 'teacher_003' }),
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
        demo({ _id: 'code_demo_003', usedByOpenid: 'demo_openid_student_001' })
      ]
    }
  });

  const result = await demoData.tagKnownDemoRecords(db, 'different-admin-openid');

  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.tagged.invite_codes, 2);
  assert.equal(
    db.updated.some(item => item.name === 'users' && item.id === 'user_admin_demo'),
    false,
    'administrator identities must never be tagged as demo accounts'
  );
  assert.equal(
    db.updated.some(item => item.name === 'invite_codes' && item.id === 'code_demo_002'),
    false,
    'an invite code already used by a real account must remain untouched'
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


test('known demo tagging skips administrator seed identities and reports unrelated missing seeds', async () => {
  const db = fakeDb({
    rows: {
      users: [{ _id: 'user_admin_demo', _openid: 'old-admin-openid', role: 'admin' }]
    }
  });
  const result = await demoData.tagKnownDemoRecords(db, 'current-admin-openid');
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(item => item.includes('user_student_001') && item.includes('不存在')));
  assert.equal(result.errors.some(item => item.includes('user_admin_demo')), false);
  assert.equal(db.updated.some(item => item.name === 'users' && item.id === 'user_admin_demo'), false);
});
