function isDemoRecord(user) {
  if (!user || user.isDemo === false || user.dataOrigin === 'real') return false;
  return user.isDemo === true || user.isExample === true || user.isTest === true || user.dataOrigin === 'demo';
}

function isRealAdminUser(user) {
  return Boolean(user && user.role === 'admin' && user.isDemo === false && user.dataOrigin === 'real');
}

function parseValidUntil(value) {
  if (value === undefined || value === null || value === '') return null;
  const raw=String(value).trim();
  const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(raw);
  const timestamp=Date.parse(dateOnly?raw+'T23:59:59.999+08:00':raw);
  return Number.isFinite(timestamp)?timestamp:NaN;
}

function getAccountAccessState(user, now = new Date()) {
  if (!user) return { allowed:false, reason:'missing' };
  if (user.role === 'admin') return isRealAdminUser(user)?{allowed:true,reason:'admin_exempt'}:{allowed:false,reason:'admin_identity_invalid'};
  if (user.status === 'deleted') return { allowed:false, reason:'deleted' };
  if (user.status === 'disabled' || user.status === 'inactive' || user.status === 'expired') return { allowed:false, reason:'disabled' };
  const validUntil=parseValidUntil(user.validUntil);
  if (Number.isNaN(validUntil)) return { allowed:false, reason:'invalid_expiry' };
  if (validUntil!==null) {
    const nowMs=now instanceof Date?now.getTime():typeof now==='number'?now:Date.parse(now);
    if (!Number.isFinite(nowMs) || validUntil<=nowMs) return { allowed:false, reason:'expired' };
  }
  return { allowed:true, reason:'active' };
}

function isLoginAllowed(user, now = new Date()) {
  if (!user || user.status === 'deleted') return false;
  if (user.role === 'admin') return isRealAdminUser(user);
  if (isDemoRecord(user)) return false;
  return getAccountAccessState(user,now).allowed;
}

module.exports = { isDemoRecord, isRealAdminUser, isLoginAllowed, parseValidUntil, getAccountAccessState };
