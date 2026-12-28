const h = require('../../utils/helpers');
Component({
  properties: {
    title: { type: String, value: '' },
    url: { type: String, value: '' },
    extractCode: { type: String, value: '' }
  },
  data: {
    platformName: '外部视频平台',
    strategyMode: 'cover_copy_sheet',
    showCopySheet: false
  },
  observers: {
    url(val) {
      const s = h.resolveVideoJumpStrategy(val);
      this.setData({ platformName: s.platform, strategyMode: s.mode });
    }
  },
  methods: {
    onTapCard() {
      if (!this.properties.url) {
        wx.showToast({ title: '暂无可用回放', icon: 'none' });
        return;
      }
      if (this.data.strategyMode === 'direct_jump') {
        wx.navigateTo({
          url: '/pages/common/webview',
          fail: () => this.setData({ showCopySheet: true })
        });
        return;
      }
      this.setData({ showCopySheet: true });
    },
    copyLink() {
      wx.setClipboardData({
        data: this.properties.url,
        success: () => wx.showToast({ title: '链接已复制', icon: 'success' })
      });
    },
    copyCode() {
      wx.setClipboardData({
        data: this.properties.extractCode,
        success: () => wx.showToast({ title: '提取码已复制', icon: 'success' })
      });
    },
    closeSheet() { this.setData({ showCopySheet: false }); },
    noop() {}
  }
});
