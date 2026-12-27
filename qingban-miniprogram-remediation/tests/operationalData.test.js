const test = require('node:test');
const assert = require('node:assert/strict');
const { filterOperationalData } = require('../cloudfunctions/admin/demoData');

test('dashboard data excludes records linked to demo users, teachers, or packages even without direct demo flags', () => {
  const result = filterOperationalData({
    users: [
      { _id: 'real-user', role: 'student' },
      { _id: 'demo-user', role: 'student', _openid: 'demo-openid', isDemo: true }
    ],
    teachers: [
      { _id: 'real-teacher', userId: 'real-user' },
      { _id: 'demo-teacher', userId: 'demo-user' }
    ],
    packages: [
      { _id: 'real-package', studentId: 'real-user', teacherId: 'real-teacher' },
      { _id: 'demo-linked-package', studentId: 'demo-user', teacherId: 'real-teacher' }
    ],
    bookings: [
      { _id: 'real-booking', studentId: 'real-user', teacherId: 'real-teacher', packageId: 'real-package' },
      { _id: 'demo-user-booking', studentId: 'demo-user', teacherId: 'real-teacher', packageId: 'real-package' },
      { _id: 'demo-teacher-booking', studentId: 'real-user', teacherId: 'demo-teacher', packageId: 'real-package' },
      { _id: 'demo-package-booking', studentId: 'real-user', teacherId: 'real-teacher', packageId: 'demo-linked-package' }
    ],
    codes: [
      { _id: 'real-code', usedByOpenid: 'real-openid' },
      { _id: 'demo-used-code', usedByOpenid: 'demo-openid' }
    ],
    internals: [
      { _id: 'real-internal', teacherId: 'real-teacher' },
      { _id: 'demo-internal', teacherId: 'demo-teacher' }
    ]
  });

  assert.deepEqual(result.users.map(x => x._id), ['real-user']);
  assert.deepEqual(result.teachers.map(x => x._id), ['real-teacher']);
  assert.deepEqual(result.packages.map(x => x._id), ['real-package']);
  assert.deepEqual(result.bookings.map(x => x._id), ['real-booking']);
  assert.deepEqual(result.codes.map(x => x._id), ['real-code']);
  assert.deepEqual(result.internals.map(x => x._id), ['real-internal']);
});

test('dashboard data excludes directly flagged demo records across every collection', () => {
  const result = filterOperationalData({
    users: [{ _id: 'u', isDemo: true }],
    teachers: [{ _id: 't', isDemo: true }],
    packages: [{ _id: 'p', isDemo: true }],
    bookings: [{ _id: 'b', isDemo: true }],
    codes: [{ _id: 'c', isDemo: true }],
    internals: [{ _id: 'i', isDemo: true }]
  });
  for (const key of ['users', 'teachers', 'packages', 'bookings', 'codes', 'internals']) {
    assert.deepEqual(result[key], [], key + ' must exclude demo rows');
  }
});
