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
