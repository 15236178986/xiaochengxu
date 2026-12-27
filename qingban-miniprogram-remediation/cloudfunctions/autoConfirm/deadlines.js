function resolveDeadline(record, field, fallbackMs) {
  if (!record || typeof record !== 'object') return null;
  const explicit = record[field];
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    const value = Date.parse(explicit);
    return Number.isFinite(value) ? value : null;
  }
  const baseTimestamp = field === 'parentDeadlineAt' && record.releasedAt
    ? record.releasedAt
    : record.submittedAt;
  const submitted = Date.parse(baseTimestamp);
  if (!Number.isFinite(submitted)) return null;
  return submitted + fallbackMs;
}

function isDeadlineExpired(record, field, fallbackMs, nowMs) {
  const deadline = resolveDeadline(record, field, fallbackMs);
  return deadline !== null && deadline <= nowMs;
}

module.exports = { resolveDeadline, isDeadlineExpired };
