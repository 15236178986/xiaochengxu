const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const walkWxml = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walkWxml(full);
  return entry.isFile() && entry.name.endsWith('.wxml') ? [full] : [];
});

test('WXML expressions do not invoke JavaScript methods unsupported by the template expression engine', () => {
  const violations = [];
  for (const file of walkWxml(path.join(root, 'miniprogram/pages'))) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
      if (/\.[A-Za-z_$][\w$]*\s*\(/.test(match[1])) {
        violations.push(path.relative(root, file) + ': ' + match[0]);
      }
    }
  }
  assert.deepEqual(violations, [], violations.join('\n'));
});
