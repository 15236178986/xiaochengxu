App({
  globalData: {
    user: null,
    teacherInfo: null,
    isRealAdmin: false,
    dataMode: 'real',
    previewRole: '',
    previewTeacherId: '',
    previewStudentId: '',
    envId: 'qingban-d7gh55yzicbb4efe6'
  },
  onLaunch() {
    const savedMode = wx.getStorageSync('qingban_data_mode');
    this.globalData.dataMode = savedMode === 'demo' ? 'demo' : 'real';
    if (!wx.cloud) {
      wx.showModal({ title: '提示', content: '请使用 2.2.3 或以上的基础库以使用云能力', showCancel: false });
      return;
    }
    wx.cloud.init({ env: this.globalData.envId, traceUser: true });
  },
  onPageNotFound() { wx.reLaunch({ url: '/pages/login/index' }); },
  getHomeByRole(role) {
    if (role === 'student') return '/pages/student/index/index';
    if (role === 'teacher') return '/pages/teacher/dashboard/index';
    if (role === 'admin') return '/pages/admin/dashboard/index';
    return '/pages/login/index';
  },
  switchDataMode(targetMode) {
    const user = this.globalData.user;
    if (!user || user.role !== 'admin' || this.globalData.isRealAdmin !== true) {
      wx.showToast({ title: '仅真实管理员可切换数据模式', icon: 'none' });
      return false;
    }
    if (targetMode !== 'real' && targetMode !== 'demo') {
      wx.showToast({ title: '无效的数据模式', icon: 'none' });
      return false;
    }
    this.globalData.dataMode = targetMode;
    this.globalData.previewRole = 'admin';
    this.globalData.previewTeacherId = '';
    this.globalData.previewStudentId = '';
    wx.setStorageSync('qingban_data_mode', targetMode);
    wx.reLaunch({ url: '/pages/admin/dashboard/index' });
    return true;
  },
  switchViewRole(targetRole) {
    if (!this.globalData.user || this.globalData.user.role !== 'admin' || !this.globalData.isRealAdmin) return;
    const role = ['admin', 'teacher', 'student'].includes(targetRole) ? targetRole : 'admin';
    if (role === 'teacher' && !this.globalData.previewTeacherId) { wx.showToast({ title: '请先在总览选择教师', icon: 'none' }); return; }
    if (role === 'student' && !this.globalData.previewStudentId) { wx.showToast({ title: '请先在总览选择学员', icon: 'none' }); return; }
    this.globalData.previewRole = role;
    wx.reLaunch({ url: this.getHomeByRole(role) });
  }
});
