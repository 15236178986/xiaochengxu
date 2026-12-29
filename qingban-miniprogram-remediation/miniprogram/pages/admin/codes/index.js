const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    roleMap: { student: '学员', teacher: '老师', admin: '管理员' },
    codeStatusMap: { unused: '未使用', used: '已使用', revoked:'已作废', expired:'已过期' },
    codes: [],
    students: [],
    role: 'student',
    presetName: '',
    presetTrialQuota: '1',
    validUntil: '',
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
  onExpiryChange(e){this.setData({validUntil:e.detail.value||''});},
  async onReissue(e){
    const codeId=e.currentTarget.dataset.id;
    const validUntil=e.currentTarget.dataset.validUntil;
    if(!codeId)return;
    const modal=await wx.showModal({title:'作废并重发邀请码',content:'原邀请码将立即作废，系统生成一个新邀请码；未核销的旧码不能再使用。'});
    if(!modal.confirm)return;
    const result=await callCloud('admin',{action:'reissueInviteCode',codeId,validUntil:this.data.validUntil||validUntil});
    if(result.ok){wx.setClipboardData({data:result.code});wx.showModal({title:'已作废并重发',content:result.code,showCancel:false});this.loadData();}
    else wx.showModal({title:'重发失败',content:result.message||'请稍后重试',showCancel:false});
  },
  async onGenerate() {
    if(!this.data.validUntil)return wx.showToast({title:'请设置邀请码有效期',icon:'none'});
    const res = await callCloud('admin', {
      action: 'generateInviteCode',
      role: this.data.role,
      presetName: this.data.presetName,
      presetTrialQuota: Number(this.data.presetTrialQuota || 1),
      validUntil:this.data.validUntil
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
