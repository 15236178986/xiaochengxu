const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('auto-confirm keeps exactly one five-minute timer trigger', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/autoConfirm/config.json'), 'utf8'));
  assert.deepEqual(config.triggers, [
    { name: 'autoConfirmEvery5Min', type: 'timer', config: '0 */5 * * * * *' }
  ]);
});
