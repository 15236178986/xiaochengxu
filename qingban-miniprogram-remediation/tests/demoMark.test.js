const test = require('node:test');
const assert = require('node:assert/strict');
const demoMark = require('../cloudfunctions/admin/demoMark');
const demoData = require('../cloudfunctions/admin/demoData');

test('legacy seed ids are recognized even when old rows lack demo flags', () => {
  assert.equal(demoMark.isDemoRecord({ _id: 'user_student_001', role: 'student' }), true);
  assert.equal(demoMark.isDemoRecord({ _id: '7a5dc1ed6b2f84300097796a3bfa1e8c', studentId: 'x' }), true);
  assert.equal(demoData.isDemoRow('users', { _id: 'user_student_001' }), true);
});

test('explicit real marker always protects the real administrator seed identity', () => {
  const admin = { _id: 'user_admin_demo', role: 'admin', isDemo: false, dataOrigin: 'real' };
  assert.equal(demoMark.isDemoRecord(admin), false);
  assert.equal(demoData.isDemoRow('users', admin), false);
});

test('data scopes separate legacy seeds from real users and retain all only in all scope', () => {
  const input = {
    users: [
      { _id: 'user_student_001', role: 'student', name: '示例学员' },
      { _id: 'real_student_001', role: 'student', name: '真实学员', isDemo: false, dataOrigin: 'real' },
      { _id: 'user_admin_demo', role: 'admin', name: '真实管理员', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [], packages: [], bookings: [], codes: [], internals: []
  };
  const demo = demoData.scopedOperationalData(input, 'demo');
  const real = demoData.scopedOperationalData(input, 'real');
  const all = demoData.scopedOperationalData(input, 'all');
  assert.deepEqual(demo.users.map(row => row._id), ['user_student_001']);
  assert.deepEqual(real.users.map(row => row._id).sort(), ['real_student_001', 'user_admin_demo']);
  assert.equal(all.users.length, 3);
});
