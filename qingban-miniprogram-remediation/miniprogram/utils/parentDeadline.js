function getParentDeadlineMs(record) { return null; }
function isParentConfirmAvailable(record, nowMs = Date.now()) { return false; }
module.exports = { getParentDeadlineMs, isParentConfirmAvailable };
