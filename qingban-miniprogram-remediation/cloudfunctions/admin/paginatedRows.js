async function getAllRows(db, collectionName, where = {}, pageSize = 100) {
  let query = db.collection(collectionName);
  if (where && Object.keys(where).length) query = query.where(where);

  const rows = [];
  let offset = 0;
  while (true) {
    const result = await query.skip(offset).limit(pageSize).get();
    const batch = result.data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += batch.length;
  }
  return { data: rows };
}

module.exports = { getAllRows };
