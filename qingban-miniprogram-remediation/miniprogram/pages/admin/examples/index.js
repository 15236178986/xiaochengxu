const { callCloud, ensureRole } = require('../../../utils/api');

const LABELS = {
  users: '账号',
  teachers: '教师资料',
  packages: '课时包',
  bookings: '课程记录',
  invite_codes: '邀请码',
  teacher_internal: '教师内部档案',
  lesson_log_versions: '回执版本'
};

Page({
  data: { groups: [], summary: {}, loading: false, busy: false, viewMode: 'demo' },

  onShow() {
    if (!ensureRole('admin')) return;
    this.loadData();
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      const result = await callCloud('admin', { action: 'listDemoData' });
      if (!result || !result.ok) {
        wx.showModal({ title: '读取失败', content: (result && result.message) || '示例数据读取失败，未执行任何修改。', showCancel: false });
        return;
      }
      const dataKey = this.data.viewMode === 'real' ? 'realItems' : (this.data.viewMode === 'unclassified' ? 'unclassifiedItems' : 'items');
      const summaryKey = this.data.viewMode === 'real' ? 'realSummary' : (this.data.viewMode === 'unclassified' ? 'unclassifiedSummary' : 'summary');
      const selected = result[dataKey] || {};
      const groups = Object.keys(LABELS).map(key => ({
        key,
        title: LABELS[key],
        items: selected[key] || []
      }));
      this.setData({ groups, summary: result[summaryKey] || {} });
    } catch (error) {
      wx.showModal({ title: '读取失败', content: error.message || '示例数据读取失败，未执行任何修改。', showCancel: false });
    } finally {
      this.setData({ loading: false });
    }
  },

  onSwitchMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!['demo', 'real', 'unclassified'].includes(mode) || mode === this.data.viewMode) return;
    this.setData({ viewMode: mode }, () => this.loadData());
  },

  onTagKnown() {
    wx.showModal({
      title: '识别旧示例数据',
      content: '仅按已知示例记录 ID 和关联关系标记；管理员、身份已变化或关联真实数据的记录会保留为待核验，不按姓名猜测。继续吗？',
      success: async result => {
        if (!result.confirm) return;
        this.setData({ busy: true });
        try {
          const response = await callCloud('admin', { action: 'tagKnownDemoRecords', confirm: true });
          wx.showModal({
            title: response.ok ? '标记完成' : '标记未完全完成',
            content: response.message || '请检查操作结果。',
            showCancel: false
          });
          await this.loadData();
        } catch (error) {
          wx.showModal({ title: '标记失败', content: error.message || '标记操作失败，请重新读取数据核查。', showCancel: false });
        } finally {
          this.setData({ busy: false });
        }
      }
    });
  },

  async onDeleteAll() {
    if (this.data.viewMode !== 'demo') return;
    this.setData({ busy: true });
    let preview;
    try {
      preview = await callCloud('admin', { action: 'previewDeleteDemoData' });
    } catch (error) {
      this.setData({ busy: false });
      wx.showModal({ title: '预检查失败', content: error.message || '无法读取关联数据，未执行清理。', showCancel: false });
      return;
    }
    this.setData({ busy: false });
    if (!preview || !preview.ok) {
      wx.showModal({ title: '预检查失败', content: (preview && preview.message) || '无法读取完整数据，未执行清理。', showCancel: false });
      return;
    }
    if (preview.blocked) {
      wx.showModal({
        title: '禁止清理',
        content: [preview.message, ...(preview.blockers || [])].join('\n'),
        showCancel: false
      });
      return;
    }
    const labels = {
      users: '示例账号', teachers: '示例教师', packages: '示例课时包',
      bookings: '示例课程', invite_codes: '示例邀请码',
      teacher_internal: '教师内部档案', lesson_log_versions: '回执历史版本'
    };
    const details = Object.entries(preview.summary || {})
      .filter(([, count]) => count > 0)
      .map(([key, count]) => `${labels[key] || key}：${count} 条`);
    wx.showModal({
      title: '清理影响预览',
      content: `预检查通过，以下数据将被清理：\n${details.join('\n') || '没有可清理的示例记录'}\n\n确认后系统会重新检查关联，再执行删除。`,
      confirmText: '确认清理',
      confirmColor: '#B42318',
      success: async result => {
        if (!result.confirm) return;
        this.setData({ busy: true });
        try {
          const response = await callCloud('admin', { action: 'deleteDemoData', confirm: true });
          await this.loadData();

          const labels = {
            users: '示例账号',
            teachers: '教师资料',
            packages: '示例课时包',
            bookings: '示例课程',
            invite_codes: '示例邀请码',
            teacher_internal: '教师内部档案',
            lesson_log_versions: '回执历史版本'
          };
          const formatCounts = counts => Object.entries(counts || {})
            .filter(([, count]) => Number(count) > 0)
            .map(([key, count]) => `${labels[key] || key}：${count} 条`);
          const deletedLines = formatCounts(response.deleted);
          const remainingLines = response.remaining === null || !response.remaining
            ? [`剩余数量无法确认：${response.remainingError || '复查未完成'}`]
            : (formatCounts(response.remaining).length ? formatCounts(response.remaining) : ['未发现剩余示例记录']);
          const failedLines = response.failed
            ? [`失败记录：${labels[response.failed.collection] || response.failed.collection} / ${response.failed.id}`, `失败原因：${response.failed.message || '未知错误'}`]
            : [];
          const blockerLines = (response.remainingBlockers || response.blockers || []).slice(0, 10);
          const title = response.ok
            ? '清理完成'
            : (response.partial ? '清理部分完成' : (response.blocked ? '已阻止清理' : '清理未完成'));
          const content = [
            response.message || '请检查操作结果。',
            '',
            '已删除：',
            ...(deletedLines.length ? deletedLines : ['0 条']),
            '',
            '剩余待核验：',
            ...remainingLines,
            ...failedLines,
            ...blockerLines,
            '',
            '页面已重新读取示例数据列表，可继续核验剩余记录。'
          ].join('\n');
          wx.showModal({ title, content, showCancel: false });
        } catch (error) {
          wx.showModal({ title: '清理失败', content: error.message || '操作未完成，请重新读取数据核查。', showCancel: false });
        } finally {
          this.setData({ busy: false });
        }
      }
    });
  },

  goBack() {
    wx.reLaunch({ url: '/pages/admin/dashboard/index' });
  }
});
