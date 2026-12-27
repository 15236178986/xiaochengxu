'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const shared = path.join(root, 'shared');
const functions = ['admin', 'auth', 'teacher', 'student', 'autoConfirm'];
const mappings = [
  ...functions.map(name => ({ source: 'demoMark.js', target: path.join(root, 'cloudfunctions', name, 'demoMark.js') })),
  { source: 'linkProviders.js', target: path.join(root, 'cloudfunctions', 'teacher', 'linkProviders.js') },
  { source: 'linkProviders.js', target: path.join(root, 'cloudfunctions', 'student', 'linkProviders.js') }
];

const checkOnly = process.argv.includes('--check');
const mismatches = [];
for (const item of mappings) {
  const sourcePath = path.join(shared, item.source);
  const source = fs.readFileSync(sourcePath, 'utf8');
  if (checkOnly) {
    if (!fs.existsSync(item.target) || fs.readFileSync(item.target, 'utf8') !== source) mismatches.push(path.relative(root, item.target));
  } else {
    fs.mkdirSync(path.dirname(item.target), { recursive: true });
    fs.writeFileSync(item.target, source);
  }
}
if (mismatches.length) {
  process.stderr.write('Shared module copies are out of sync:\n' + mismatches.join('\n') + '\n');
  process.exitCode = 1;
} else {
  process.stdout.write(checkOnly ? 'Shared module copies are in sync.\n' : 'Shared modules copied to CloudBase functions.\n');
}
