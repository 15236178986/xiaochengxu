'use strict';

const demoStore = require('./demoStore');

function callCloud(name, data = {}) {
  const app = getApp();
  const mode = (app && app.globalData && app.globalData.dataMode) || 'demo';
  const viewRole = (app && app.globalData && app.globalData.activeViewRole) || 'admin';
  const isRealAdmin = !!(app && app.globalData && app.globalData.isRealAdmin);

  if (mode === 'demo' && name !== 'authService') {
    return Promise.resolve(demoStore.handle(name, data));
  }
  if (mode === 'demo' && name === 'authService' && data.action !== 'getSession') {
    return Promise.resolve(demoStore.handle(name, data));
  }

  if (!wx.cloud || !wx.cloud.callFunction) {
    return Promise.resolve(demoStore.handle(name, data));
  }

  const payload = Object.assign({}, data, {
    dataMode: isRealAdmin ? mode : undefined,
    viewRole: isRealAdmin ? viewRole : undefined
  });

  return wx.cloud.callFunction({
    name,
    data: payload
  }).then((res) => {
    const r = (res && res.result) || { ok: false, error: '云函数返回为空' };
    if (r && r.ok === false && r.error) {
      wx.showToast({ title: String(r.error).slice(0, 18), icon: 'none' });
    }
    return r;
  }).catch((err) => {
    const msg = (err && (err.errMsg || err.message)) || '网络或云函数异常';
    wx.showToast({ title: '请求失败，请稍后重试', icon: 'none' });
    return { ok: false, error: msg };
  });
}

module.exports = {
  callCloud,
  getDemoBadges: demoStore.getBadges
};
