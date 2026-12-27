const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

for (const page of [
  'miniprogram/pages/student/bookings/index.js',
  'miniprogram/pages/admin/bookings/index.js'
]) {
  test(page + ' anchors legacy parent countdown to release time when available', () => {
    const source = fs.readFileSync(path.join(root, page), 'utf8');
    assert.match(source, /releasedAt\s*\|\|\s*b\.submittedAt/);
  });
}
