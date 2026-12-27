const demoMark = require('./demoMark');

function isDemoRecord(user) { return demoMark.isDemoRecord(user); }

function isRealAdminUser(user) {
  return Boolean(user && user.role === 'admin' && !isDemoRecord(user));
}

function isLoginAllowed(user) {
  return Boolean(user && !isDemoRecord(user));
}

module.exports = { isDemoRecord, isRealAdminUser, isLoginAllowed };
