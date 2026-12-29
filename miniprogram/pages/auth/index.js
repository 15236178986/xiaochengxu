'use strict';

const { callCloud } = require('../../utils/request');

Page({
  data: {
    code: '',
    name: '',
    phone: '',
    gradeLevel: '',
    school: '',
    subjectsText: '',
    submitting: false
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    if (!['code', 'name', 'phone', 'gradeLevel', 'school', 'subjectsText'].includes(field)) return;
    this.setData({ [field]: event.detail.value || '' });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    const code = String(this.data.code || '').trim().toUpperCase();
    const name = String(this.data.name || '').trim();
    if (!code) return wx.showToast({ title: '请输入邀请码', icon: 'none' });
    if (!name) return wx.showToast({ title: '请填写姓名', icon: 'none' });

    this.setData({ submitting: true });
    wx.showLoading({ title: '验证邀请码' });
    try {
      const subjects = String(this.data.subjectsText || '')
        .split(/[，,、]/)
        .map(item => item.trim())
        .filter(Boolean)
        .slice(0, 8);
      const result = await callCloud('authService', {
        action: 'redeemInviteCode',
        code,
        name,
        phone: this.data.phone,
        gradeLevel: this.data.gradeLevel,
        school: this.data.school,
        subjects
      });
      if (!result || !result.ok) throw new Error((result && (result.error || result.message)) || '邀请码核销失败');
      wx.hideLoading();
      wx.showToast({ title: '账号创建成功', icon: 'success' });
      const app = getApp();
      const ready = await app.refreshSession({ redirect: true });
      if (!ready) throw new Error('账号已创建，但登录状态未能刷新，请重新进入小程序');
    } catch (error) {
      wx.hideLoading();
      wx.showModal({ title: '注册失败', content: error.message || '请检查邀请码后重试', showCancel: false });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
