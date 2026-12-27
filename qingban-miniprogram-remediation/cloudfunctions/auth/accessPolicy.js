function isDemoRecord(user) {
  if (!user || user.isDemo === false || user.dataOrigin === 'real') return false;
  return user.isDemo === true || user.isExample === true || user.isTest === true || user.dataOrigin === 'demo';
}

function isRealAdminUser(user) {
  return Boolean(user && user.role === 'admin' && user.isDemo === false && user.dataOrigin === 'real');
}

function isLoginAllowed(user) {
  return Boolean(user && !isDemoRecord(user));
}

module.exports = { isDemoRecord, isRealAdminUser, isLoginAllowed };
