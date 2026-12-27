const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const walk = (dir, extension) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walk(full, extension);
  return entry.isFile() && entry.name.endsWith(extension) ? [full] : [];
});

test('all page buttons use shared app.wxss button classes and pages do not override global controls', () => {
  const appStyles = fs.readFileSync(path.join(root, 'miniprogram/app.wxss'), 'utf8');
  for (const selector of ['.btn', '.card', '.bottom-nav', '.nav-item']) {
    assert.ok(appStyles.includes(selector + ' {'), 'global stylesheet must define ' + selector);
  }

  const wxmlFiles = walk(path.join(root, 'miniprogram/pages'), '.wxml');
  const unstyled = [];
  for (const file of wxmlFiles) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/<button\b[^>]*>/g)) {
      if (!/\bclass="[^"]*\bbtn\b/.test(match[0])) {
        unstyled.push(path.relative(root, file) + ': ' + match[0]);
      }
    }
  }
  assert.deepEqual(unstyled, [], unstyled.join('\n'));

  const wxssFiles = walk(path.join(root, 'miniprogram/pages'), '.wxss');
  const overrides = [];
  for (const file of wxssFiles) {
    const source = fs.readFileSync(file, 'utf8');
    const matches = [...source.matchAll(/(^|\n)\s*\.(?:btn(?:-[\w-]+)?|card|bottom-nav|nav-item)\s*\{/g)];
    if (matches.length) overrides.push(path.relative(root, file));
  }
  assert.deepEqual(overrides, [], overrides.join('\n'));
});
