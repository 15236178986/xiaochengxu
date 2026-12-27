const test = require('node:test');
const assert = require('node:assert/strict');
const { getAllRows } = require('../cloudfunctions/admin/paginatedRows');

test('admin paginated reader returns every row across collection pages', async () => {
  const rows = Array.from({ length: 235 }, (_, index) => ({ _id: 'row-' + index }));
  const offsets = [];
  let activeOffset = 0;
  let activeLimit = 0;
  const db = {
    collection(name) {
      assert.equal(name, 'bookings');
      return {
        where(criteria) {
          assert.deepEqual(criteria, { status: 'completed' });
          return this;
        },
        skip(offset) {
          activeOffset = offset;
          offsets.push(offset);
          return this;
        },
        limit(limit) {
          activeLimit = limit;
          return this;
        },
        async get() {
          return { data: rows.slice(activeOffset, activeOffset + activeLimit) };
        }
      };
    }
  };

  const result = await getAllRows(db, 'bookings', { status: 'completed' }, 100);

  assert.equal(result.data.length, 235);
  assert.deepEqual(result.data.map(row => row._id), rows.map(row => row._id));
  assert.deepEqual(offsets, [0, 100, 200]);
});

test('admin cloud function imports and uses the paginated reader for list and export paths', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');

  assert.match(source, /const \{ getAllRows \} = require\(['"]\.\/paginatedRows['"]\)/);
  assert.match(source, /getAllRows\(db, 'users'\)/);
  assert.match(source, /getAllRows\(db, 'bookings'\)/);
  assert.match(source, /getAllRows\(db, 'lesson_log_versions', \{ bookingId: event\.bookingId \}\)/);
  assert.doesNotMatch(source, /getAllRows\(['"](?:users|teachers|teacher_internal|packages|bookings|invite_codes|lesson_log_versions)['"]/);
});
