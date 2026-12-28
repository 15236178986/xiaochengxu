const test = require('node:test');
const assert = require('node:assert/strict');
const { filterAutoConfirmCandidates } = require('../cloudfunctions/autoConfirm/dataIsolation');

const realStudent = { _id: 'rs', role: 'student', isDemo: false, dataOrigin: 'real' };
const demoStudent = { _id: 'ds', role: 'student', isDemo: true, dataOrigin: 'demo' };
const realOwner = { _id: 'rtu', role: 'teacher', teacherId: 'rt', isDemo: false, dataOrigin: 'real' };
const demoOwner = { _id: 'dtu', role: 'teacher', teacherId: 'dt', isDemo: true, dataOrigin: 'demo' };
const realTeacher = { _id: 'rt', userId: 'rtu', isDemo: false, dataOrigin: 'real' };
const demoTeacher = { _id: 'dt', userId: 'dtu', isDemo: true, dataOrigin: 'demo' };
const realPackage = { _id: 'rp', studentId: 'rs', teacherId: 'rt', isDemo: false, dataOrigin: 'real' };
const demoPackage = { _id: 'dp', studentId: 'ds', teacherId: 'dt', isDemo: true, dataOrigin: 'demo' };

function fixtures() {
  return {
    users: [realStudent, demoStudent, realOwner, demoOwner, { _id: 'unknown-student', role: 'student' }],
    teachers: [realTeacher, demoTeacher],
    packages: [realPackage, demoPackage],
    bookings: [
      { _id: 'real-booking', studentId: 'rs', teacherId: 'rt', packageId: 'rp', type: 'formal', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-booking', studentId: 'ds', teacherId: 'dt', packageId: 'dp', type: 'formal', isDemo: true, dataOrigin: 'demo' },
      { _id: 'unknown-booking', studentId: 'unknown-student', teacherId: 'rt', type: 'trial' },
      { _id: 'real-to-demo-student', studentId: 'ds', teacherId: 'rt', type: 'trial', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-to-real-package', studentId: 'ds', teacherId: 'dt', packageId: 'rp', type: 'formal', isDemo: true, dataOrigin: 'demo' }
    ]
  };
}

test('auto-confirm candidates are partitioned by each booking record mode', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates(f.bookings, f);
  assert.deepEqual(result.real.map(row => row._id), ['real-booking']);
  assert.deepEqual(result.demo.map(row => row._id), ['demo-booking']);
});

test('unclassified bookings never enter real or demo auto-confirm candidates', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates([f.bookings.find(row => row._id === 'unknown-booking')], f);
  assert.deepEqual(result, { real: [], demo: [] });
});

test('auto-confirm rejects cross-mode student, teacher and package relationships', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates(f.bookings, f);
  const accepted = [...result.real, ...result.demo].map(row => row._id);
  assert.equal(accepted.includes('real-to-demo-student'), false);
  assert.equal(accepted.includes('demo-to-real-package'), false);
});

test('demo booking may use a legacy unmarked package only when its student and teacher chain is verified demo', () => {
  const f = fixtures();
  const legacyPackage = { _id: 'legacy-dp', studentId: 'ds', teacherId: 'dt' };
  const booking = { _id: 'demo-legacy-package-booking', studentId: 'ds', teacherId: 'dt', packageId: 'legacy-dp', type: 'formal', isDemo: true, dataOrigin: 'demo' };
  const result = filterAutoConfirmCandidates([booking], { ...f, packages: [legacyPackage] });
  assert.deepEqual(result.demo.map(row => row._id), ['demo-legacy-package-booking']);
});
