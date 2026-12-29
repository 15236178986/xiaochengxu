'use strict';

function classifyMode(row) {
  if (!row || typeof row !== 'object') return { mode: 'unclassified', reason: 'missing_record' };
  const demo = row.isDemo === true && row.dataOrigin === 'demo';
  const real = row.isDemo === false && row.dataOrigin === 'real';
  if (demo) return { mode: 'demo', reason: '' };
  if (real) return { mode: 'real', reason: '' };
  const hasDemoSignal = row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
  const hasRealSignal = row.isDemo === false || row.dataOrigin === 'real';
  if (hasDemoSignal && hasRealSignal) return { mode: 'conflict', reason: 'conflicting_markers' };
  return { mode: 'unclassified', reason: 'missing_or_incomplete_markers' };
}

function buildDataClassificationOverview(collections = {}) {
  const summary = { real: 0, demo: 0, unclassified: 0, conflict: 0, total: 0 };
  const overview = {};
  const anomalies = [];
  for (const [collection, rowsValue] of Object.entries(collections || {})) {
    const rows = Array.isArray(rowsValue) ? rowsValue : [];
    const counts = { real: 0, demo: 0, unclassified: 0, conflict: 0, total: rows.length };
    for (const row of rows) {
      const result = classifyMode(row);
      counts[result.mode] += 1;
      summary[result.mode] += 1;
      summary.total += 1;
      if (result.mode === 'unclassified' || result.mode === 'conflict') {
        anomalies.push({
          collection,
          id: row && row._id ? String(row._id) : '',
          mode: result.mode,
          reason: result.reason,
          name: row && (row.name || row.title || row.studentName || row.teacherName) || '',
          isDemo: row && row.isDemo,
          dataOrigin: row && row.dataOrigin,
          createdAt: row && row.createdAt || ''
        });
      }
    }
    overview[collection] = counts;
  }
  return { summary, collections: overview, anomalies };
}

module.exports = { classifyMode, buildDataClassificationOverview };
