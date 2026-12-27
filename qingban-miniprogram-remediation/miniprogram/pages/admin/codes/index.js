const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    roleMap: { student: '学员', teacher: '老师', admin: '管理员' },
    codeStatusMap: { unused: '未使用', used: '已使用' },
    codes: [],
    students: [],
    role: 'student',
    presetName: '',
    presetTrialQuota: '1',
    trialAddCount: '1'
  },
  onShow() {
    if (!ensureRole('admin')) return;
    this.setData({ isRealAdmin: isRealAdmin() });
    this.loadData();
  },
  async loadData() {
    const res = await callCloud('admin', { action: 'getDashboard' });
    if (res.ok) {
      this.setData({
        codes: res.codes || [],
        students: res.students || [],
      });
    }
  },
  onPickRole(e) {
    this.setData({ role: e.currentTarget.dataset.role });
  },
  onInput(e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
  },
  async onGenerate() {
    const res = await callCloud('admin', {
      action: 'generateInviteCode',
      role: this.data.role,
      presetName: this.data.presetName,
      presetTrialQuota: Number(this.data.presetTrialQuota || 1)
    });
    if (res.ok) {
      wx.setClipboardData({ data: res.code });
      wx.showModal({ title: '已生成并复制', content: res.code, showCancel: false });
      this.loadData();
    }
  },
  async onAddTrial(e) {
    const id = e.currentTarget.dataset.id;
    const res = await callCloud('admin', { action: 'adjustStudentQuota', studentId: id, trialQuotaDelta: Number(this.data.trialAddCount || 1) });
    if (res.ok) {
      wx.showToast({ title: '试课次数已增加', icon: 'success' });
      this.loadData();
    }
  },
  async onAddManagementGift(e) { const id = e.currentTarget.dataset.id; const r = await callCloud("admin", { action: "adjustManagementGiftQuota", studentId: id, delta: 1, reason: "管理员赠送管理赠课" }); if (r.ok) { wx.showToast({ title: "管理赠课 +1", icon: "success" }); this.loadData(); } },
  async onResetBind(e) {
    const id = e.currentTarget.dataset.id;
    const res = await callCloud('admin', { action: 'resetUserBinding', userId: id });
    if (res.ok) {
      wx.showToast({ title: '已重置绑定', icon: 'success' });
      this.loadData();
    }
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onSwitchRole(e) {
    getApp().switchViewRole(e.currentTarget.dataset.role);
  },
});
