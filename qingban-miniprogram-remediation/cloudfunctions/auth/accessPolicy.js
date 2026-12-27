function isDemoRecord(user) {
  if (!user || user.isDemo === false || user.dataOrigin === 'real') return false;
  return user.isDemo === true || user.isExample === true || user.isTest === true || user.dataOrigin === 'demo';
}

function isRealAdminUser(user) {
  return Boolean(user && user.role === 'admin' && user.isDemo === false && user.dataOrigin === 'real');
}

function isLoginAllowed(user) {
  if (!user) return false;
  if (user.role === 'admin') return isRealAdminUser(user);
  return !isDemoRecord(user);
}

module.exports = { isDemoRecord, isRealAdminUser, isLoginAllowed };
