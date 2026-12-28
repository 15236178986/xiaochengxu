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
    renewSubmitting: false,
    adjustModalVisible: false,
    adjustTarget: null,
    adjustRemaining: '0',
    adjustSubmitting: false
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
        packages: (res.packages || []).filter(pkg => pkg.status !== 'deleted'),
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
  async onVoidRemaining(e) {
    const id = e.currentTarget.dataset.id;
    const pkg = this.data.packages.find(row => row._id === id);
    if (!pkg || Number(pkg.remainingLessons || 0) < 1) return;
    const qty = Number(pkg.remainingLessons || 0);
    const modal = await wx.showModal({
      title: '作废剩余课时',
      content: `仅作废当前剩余的 ${qty} 节；已消课、待确认和爽约记录不变。课时包及操作记录会保留，作废后不能直接恢复。`
    });
    if (!modal.confirm) return;
    const res = await callCloud('admin', { action: 'voidPackageRemainingLessons', packageId: id });
    if (res.ok) {
      wx.showToast({ title: '剩余课时已作废', icon: 'success' });
      this.loadData();
    }
  },
  onOpenAdjust(e) {
    const id = e.currentTarget.dataset.id;
    const pkg = this.data.packages.find(row => row._id === id);
    if (!pkg) return;
    this.setData({
      adjustModalVisible: true,
      adjustTarget: { _id: pkg._id, studentName: pkg.studentName, teacherName: pkg.teacherName, subject: pkg.subject },
      adjustRemaining: String(Number(pkg.remainingLessons || 0)),
      adjustSubmitting: false
    });
  },
  onAdjustInput(e) { this.setData({ adjustRemaining: e.detail.value }); },
  onCloseAdjust() { this.setData({ adjustModalVisible: false, adjustTarget: null, adjustSubmitting: false }); },
  async onConfirmAdjust() {
    if (this.data.adjustSubmitting || !this.data.adjustTarget) return;
    const raw = String(this.data.adjustRemaining == null ? '' : this.data.adjustRemaining).trim();
    if (!/^\\d+$/.test(raw)) return wx.showToast({ title: '请输入0或正整数', icon: 'none' });
    const qty = Number(raw);
    if (!Number.isSafeInteger(qty) || qty < 0) return wx.showToast({ title: '剩余课时必须是非负整数', icon: 'none' });
    this.setData({ adjustSubmitting: true });
    const res = await callCloud('admin', {
      action: 'adjustPackageRemainingLessons',
      packageId: this.data.adjustTarget._id,
      remainingLessons: qty
    });
    this.setData({ adjustSubmitting: false });
    if (res.ok) {
      this.setData({ adjustModalVisible: false, adjustTarget: null });
      wx.showToast({ title: '剩余课时已调整', icon: 'success' });
      this.loadData();
    }
  },
  async onDeletePackage(e) {
    const id = e.currentTarget.dataset.id;
    const modal = await wx.showModal({
      title: '删除误创建课时包',
      content: '仅用于误创建且没有任何关联课程记录、已消课、待确认或爽约记录的课时包。采用软删除，数据库保留原记录和操作历史，不会物理删除。'
    });
    if (!modal.confirm) return;
    const res = await callCloud('admin', { action: 'deletePackage', packageId: id });
    if (res.ok) {
      wx.showToast({ title: '误创建课时包已移出业务列表', icon: 'success' });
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
