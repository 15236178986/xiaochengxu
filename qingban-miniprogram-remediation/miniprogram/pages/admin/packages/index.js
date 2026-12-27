const { callCloud, ensureRole, isRealAdmin, PKG_STATUS_MAP } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    packages: [],
    students: [],
    teachers: [],
    studentNames: [],
    teacherNames: [],
    studentIdx: 0,
    teacherIdx: 0,
    subject: '数学',
    addLessons: '10',
    statusMap: PKG_STATUS_MAP,
    renewModalVisible: false,
    renewTarget: null,
    renewLessons: '5',
    renewSubmitting: false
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
        packages: res.packages || [],
        students: res.students || [],
        teachers: res.teachers || [],
        studentNames: (res.students || []).map((s) => s.name),
        teacherNames: (res.teachers || []).map((t) => t.name)
      });
    }
  },
  onPickStudent(e) { this.setData({ studentIdx: Number(e.detail.value) }); },
  onPickTeacher(e) { this.setData({ teacherIdx: Number(e.detail.value) }); },
  onInput(e) { this.setData({ [e.currentTarget.dataset.field]: e.detail.value }); },
  async onAssign() {
    const s = this.data.students[this.data.studentIdx];
    const t = this.data.teachers[this.data.teacherIdx];
    if (!s || !t) return;
    const res = await callCloud('admin', {
      action: 'assignOrRenewPackage',
      studentId: s._id,
      teacherId: t._id,
      subject: this.data.subject,
      addLessons: Number(this.data.addLessons || 10)
    });
    if (res.ok) {
      wx.showToast({ title: '已分配课时包', icon: 'success' });
      this.loadData();
    }
  },
  onOpenRenew(e) {
    const ds = e.currentTarget.dataset;
    this.setData({
      renewModalVisible: true,
      renewTarget: {
        _id: ds.id,
        studentName: ds.student || '',
        teacherName: ds.teacher || '',
        subject: ds.subject || ''
      },
      renewLessons: '5',
      renewSubmitting: false
    });
  },
  onCloseRenew() {
    this.setData({ renewModalVisible: false, renewTarget: null, renewSubmitting: false });
  },
  onSelectRenewPreset(e) {
    this.setData({ renewLessons: String(e.currentTarget.dataset.val) });
  },
  onRenewInput(e) {
    this.setData({ renewLessons: e.detail.value });
  },
  noop() {},
  async onConfirmRenew() {
    if (this.data.renewSubmitting || !this.data.renewTarget) return;
    const raw = String(this.data.renewLessons || '').trim();
    if (!/^\d+$/.test(raw)) {
      wx.showToast({ title: '请输入 1 至 200 的正整数', icon: 'none' });
      return;
    }
    const qty = Number(raw);
    if (qty < 1 || qty > 200) {
      wx.showToast({ title: '课时数须为 1 至 200 的正整数', icon: 'none' });
      return;
    }
    this.setData({ renewSubmitting: true });
    const res = await callCloud('admin', {
      action: 'assignOrRenewPackage',
      packageId: this.data.renewTarget._id,
      lessons: qty
    });
    this.setData({ renewSubmitting: false });
    if (res.ok) {
      this.setData({ renewModalVisible: false, renewTarget: null });
      wx.showToast({ title: res.message || `已续课 ${qty} 节`, icon: 'success' });
      this.loadData();
    }
  },
  async onConfirmClose(e) {
    const id = e.currentTarget.dataset.id;
    const res = await callCloud('admin', { action: 'confirmClosePackage', packageId: id });
    if (res.ok) {
      wx.showToast({ title: '已确认结单', icon: 'success' });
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
