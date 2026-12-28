const { callCloud } = require('../../../utils/request');
Page({
  data: { detail: { account: {}, packages: [], bookings: [] } },
  onLoad(q) {
    callCloud('accountService', { action: 'getAccountDetail', accountId: q.id }).then((res) => {
      if (res && res.ok) this.setData({ detail: res.data });
    });
  }
});