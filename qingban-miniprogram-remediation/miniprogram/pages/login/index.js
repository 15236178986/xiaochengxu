const { callCloud } = require('../../utils/api');

Page({
  data: {
    loading: true,
    code: '',
    name: '',
    grade: '',
    submitting: false
  },
  onLoad() {
    this.doAutoLogin();
  },
  async doAutoLogin() {
    this.setData({ loading: true });
    const res = await callCloud('auth', { action: 'login' });
    this.setData({ loading: false });
    if (res.ok && res.bound && res.user) {
      const app = getApp();
      app.globalData.user = res.user;
      app.globalData.teacherInfo = res.teacherInfo || null;
      app.globalData.isRealAdmin = res.isRealAdmin === true && res.user.role === 'admin';
      app.globalData.previewRole = res.user.role;
      wx.reLaunch({ url: app.getHomeByRole(res.user.role) });
    }
  },
  onInputCode(e) {
    this.setData({ code: e.detail.value });
  },
  onInputName(e) {
    this.setData({ name: e.detail.value });
  },
  onInputGrade(e) {
    this.setData({ grade: e.detail.value });
  },
  async onBind() {
    if (!this.data.code.trim()) {
      wx.showToast({ title: '请输入一次性邀请码', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    const res = await callCloud('auth', {
      action: 'redeemInviteCode',
      code: this.data.code,
      name: this.data.name,
      grade: this.data.grade
    });
    this.setData({ submitting: false });
    if (res.ok && res.user) {
      wx.showToast({ title: '绑定成功', icon: 'success' });
      const app = getApp();
      app.globalData.user = res.user;
      app.globalData.isRealAdmin = res.isRealAdmin === true && res.user.role === 'admin';
      app.globalData.previewRole = res.user.role;
      setTimeout(() => {
        wx.reLaunch({ url: app.getHomeByRole(res.user.role) });
      }, 400);
    }
  }
});
