const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const walkJs = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walkJs(full);
  return entry.isFile() && entry.name.endsWith('.js') ? [full] : [];
});

test('every literal frontend callCloud action has a handler in its matching cloud function', () => {
  const functionNames = ['admin', 'teacher', 'student', 'auth'];
  const backendActions = {};
  for (const name of functionNames) {
    const source = fs.readFileSync(path.join(root, 'cloudfunctions', name, 'index.js'), 'utf8');
    backendActions[name] = new Set(
      [...source.matchAll(/action\\s*===?\\s*['"]([^'"]+)['"]/g)].map(match => match[1])
    );
  }

  const missing = [];
  const pageFiles = walkJs(path.join(root, 'miniprogram', 'pages'));
  for (const file of pageFiles) {
    const source = fs.readFileSync(file, 'utf8');
    const calls = /callCloud\\(\\s*['"]([^'"]+)['"]\\s*,\\s*\\{/g;
    let match;
    while ((match = calls.exec(source))) {
      const functionName = match[1];
      const snippet = source.slice(match.index, match.index + 500);
      const actionMatch = snippet.match(/action\\s*:\\s*['"]([^'"]+)['"]/);
      if (!actionMatch) {
        missing.push(path.relative(root, file) + ': callCloud action is not a literal');
        continue;
      }
      const action = actionMatch[1];
      if (!backendActions[functionName] || !backendActions[functionName].has(action)) {
        missing.push(path.relative(root, file) + ': ' + functionName + '.' + action);
      }
    }
  }

  assert.deepEqual(missing, [], missing.join('\\n'));
});
