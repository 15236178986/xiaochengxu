'use strict';
const { callCloud } = require('../../utils/request');
const { roleLabel, statusLabel } = require('../../utils/labels');

const LANDING_MAP = {
  admin: '/pages/admin/preview/index',
  teacher: '/pages/teacher/workspace/index',
  student: '/pages/student/teachers/index'
};

Page({
  data: {
    inviteCode: '',
    submitting: false,
    sessionLoaded: false,
    gateBlocked: false,
    gateReason: '',
    role: 'student',
    roleLabel: '学生',
    statusLabel: '正常',
    dataMode: 'demo'
  },
  onShow() {
    const app = getApp();
    this.setData({ dataMode: (app && app.globalData && app.globalData.dataMode) || 'demo' });
    if (app && typeof app.loadSession === 'function') {
      app.loadSession().then((gd) => this.syncFromSession(gd));
    } else {
      this.syncFromSession((app && app.globalData) || {});
    }
  },
  syncFromSession(gd) {
    const role = gd.userRole || 'student';
    const status = gd.accountStatus || 'active';
    const expired = gd.role !== 'admin' && gd.expiresAt && Date.now() > gd.expiresAt;
    const blocked = gd.loginAllowed === false || status === 'disabled' || expired;
    let gateReason = '';
    if (status === 'disabled') gateReason = '当前账号已被停用，请联系教务管理员恢复后再试。';
    else if (expired) gateReason = '当前账号已超过有效期，请联系教务管理员续期后再试。';
    else if (gd.loginAllowed === false) gateReason = '当前账号暂未开通访问权限，请使用邀请码激活或联系管理员。';
    this.setData({
      sessionLoaded: true,
      role,
      roleLabel: roleLabel(role),
      statusLabel: statusLabel(status),
      gateBlocked: Boolean(blocked && gd.dataMode !== 'demo'),
      gateReason,
      dataMode: gd.dataMode || 'demo'
    });
  },
  onCodeInput(e) { this.setData({ inviteCode: e.detail.value || '' }); },
  redeemCode() {
    const code = (this.data.inviteCode || '').trim();
    if (!code) { wx.showToast({ title: '请输入邀请码', icon: 'none' }); return; }
    this.setData({ submitting: true });
    callCloud('authService', { action: 'redeemInviteCode', code }).then((res) => {
      this.setData({ submitting: false });
      if (!res || !res.ok) {
        wx.showToast({ title: (res && res.error) || '邀请码验证失败', icon: 'none' });
        return;
      }
      const targetRole = (res.data && res.data.targetRole) || 'student';
      const app = getApp();
      if (app && app.globalData) {
        app.globalData.userRole = targetRole;
        app.globalData.activeViewRole = targetRole;
        if (res.data && res.data.accountId) app.globalData.userId = res.data.accountId;
      }
      wx.showToast({ title: '激活成功', icon: 'success' });
      wx.reLaunch({ url: LANDING_MAP[targetRole] || LANDING_MAP.student });
    });
  },
  enterByRole() {
    const target = LANDING_MAP[this.data.role] || LANDING_MAP.student;
    wx.reLaunch({ url: target });
  },
  enterDemoPreview() {
    const app = getApp();
    if (app && app.globalData) {
      app.globalData.dataMode = 'demo';
      app.globalData.activeViewRole = 'admin';
    }
    wx.reLaunch({ url: LANDING_MAP.admin });
  }
});
