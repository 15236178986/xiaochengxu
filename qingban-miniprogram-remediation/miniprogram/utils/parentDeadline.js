const PARENT_CONFIRM_WINDOW_MS = 48 * 60 * 60 * 1000;

function getParentDeadlineMs(record) {
  if (!record || typeof record !== 'object') return null;
  const explicit = record.parentDeadlineAt;
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    const value = Date.parse(explicit);
    return Number.isFinite(value) ? value : null;
  }
  const anchor = record.releasedAt || record.submittedAt;
  const timestamp = Date.parse(anchor);
  return Number.isFinite(timestamp) ? timestamp + PARENT_CONFIRM_WINDOW_MS : null;
}

function isParentConfirmAvailable(record, nowMs = Date.now()) {
  if (!record || !['pending_parent_confirm', 'pending_confirm'].includes(record.status)) return false;
  const deadline = getParentDeadlineMs(record);
  return deadline !== null && deadline > nowMs;
}

module.exports = { getParentDeadlineMs, isParentConfirmAvailable };
