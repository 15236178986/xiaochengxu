const { callCloud, getDemoBadges } = require('../../utils/request');

const TAB_DEFS = {
  admin: [
    { key: 'overview', label: '总览', icon: '⊞', url: '/pages/admin/preview/index' },
    { key: 'accounts', label: '账号', icon: '👤', url: '/pages/admin/accounts/index' },
    { key: 'teachers', label: '教师', icon: '🎓', url: '/pages/admin/teachers/index' },
    { key: 'students', label: '学生', icon: '👥', url: '/pages/admin/students/index' },
    { key: 'data', label: '数据', icon: '▤', url: '/pages/admin/data/index' }
  ],
  teacher: [
    { key: 'workbench', label: '工作台', icon: '📅', url: '/pages/teacher/workspace/index' },
    { key: 'receipts', label: '待回执', icon: '📝', url: '/pages/teacher/workspace/index?tab=receipts' },
    { key: 'students', label: '我的学生', icon: '👥', url: '/pages/teacher/packages/index' },
    { key: 'profile', label: '我的资料', icon: '👤', url: '/pages/teacher/profile/index' }
  ],
  student: [
    { key: 'book', label: '约课', icon: '🕒', url: '/pages/student/teachers/index' },
    { key: 'courses', label: '课程', icon: '📘', url: '/pages/student/bookings/index' },
    { key: 'replays', label: '回放', icon: '▶', url: '/pages/student/replays/index' },
    { key: 'complaint', label: '回执确认', icon: '💬', url: '/pages/student/receipts/index' }
  ]
};

Component({
  properties: {
    role: { type: String, value: 'admin' },
    active: { type: String, value: 'overview' }
  },
  data: { tabs: [] },
  lifetimes: { attached() { this.buildTabs(); } },
  pageLifetimes: { show() { this.buildTabs(); } },
  methods: {
    applyBadges(r, badges) {
      const b = badges || {};
      const list = (TAB_DEFS[r] || TAB_DEFS.admin).map((it) => {
        let badge = 0;
        if (r === 'admin' && it.key === 'teachers') badge = b.pendingTeachers || 0;
        if (r === 'admin' && it.key === 'data') badge = b.anomalies || 0;
        if (r === 'teacher' && it.key === 'receipts') badge = b.pendingReceipts || 0;
        if (r === 'teacher' && it.key === 'students') badge = b.pendingBookingReqs || 0;
        if (r === 'student' && it.key === 'complaint') badge = b.pendingConfirms || 0;
        return Object.assign({}, it, { badge });
      });
      this.setData({ tabs: list });
    },
    buildTabs() {
      const app = getApp();
      const gd = (app && app.globalData) || {};
      const r = this.properties.role || (gd.activeViewRole || 'admin');
      const mode = gd.dataMode || 'demo';
      if (mode === 'demo') {
        this.applyBadges(r, getDemoBadges ? getDemoBadges() : {});
        return;
      }
      this.applyBadges(r, {});
      callCloud('dataService', { action: 'getBadges' }).then((res) => {
        if (res && res.ok && res.data) {
          this.applyBadges(r, res.data);
        }
      });
    },
    onTapTab(e) {
      const url = e.currentTarget.dataset.url;
      if (!url) return;
      wx.reLaunch({ url });
    }
  }
});
