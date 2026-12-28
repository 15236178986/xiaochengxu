'use strict';

function callCloud(name, data = {}) {
  const app = getApp();
  const payload = Object.assign({}, data, {
    dataMode: app.globalData.isRealAdmin ? app.globalData.dataMode : undefined,
    viewRole: app.globalData.isRealAdmin ? app.globalData.activeViewRole : undefined
  });
  return wx.cloud.callFunction({
    name,
    data: payload
  }).then((res) => res.result || { ok: false, error: '云函数返回为空' });
}

module.exports = {
  callCloud
};
