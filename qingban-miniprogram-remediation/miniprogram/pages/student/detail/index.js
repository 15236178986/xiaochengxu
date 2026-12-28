const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');
const { getDefaultScheduledAt } = require('../../../utils/schedule');
const { resolvePortfolioVideos, getPortfolioVideos } = require('../../../utils/videoPlayback');
const { resolveCloudMedia } = require('../../../utils/cloudMedia');

function inferPlatformHint(url) {
  const s = String(url || '').toLowerCase();
  if (s.includes('bilibili.com') || s.includes('b23.tv')) return '哔哩哔哩';
  if (s.includes('meeting.tencent.com')) return '腾讯会议回放';
  if (s.includes('pan.baidu.com')) return '百度网盘';
  if (s.includes('aliyundrive.com') || s.includes('alipan.com')) return '阿里云盘';
  if (s.includes('pan.quark.cn')) return '夸克网盘';
  return '外部链接';
}

function getVideoPlatformHint(video) {
  if (!video) return '外部链接';
  return video.linkLabel || inferPlatformHint(video.url);
}

Page({
  data: {
    isRealAdmin: false,
    isDemoPreview: false,
    canWriteStudentActions: true,
    teacherId: '',
    teacher: null,
    canBook: false,
    isFavorite: false,
    isSelected: false,
    requestedBookingType: '',
    activePackages: [],
    quota: { trialUsedCount: 0, trialQuota: 0, compTrialQuota: 0, managementGiftQuota: 0, trialCap: 6 },
    selectedSubject: '',
    selectedSlot: '',
    scheduledAt: '',
    bookingType: 'trial',
    selectedPackageId: '',
    submitting: false,
    showVideoModal: false,
    selectedVideo: null,
    videoPlatformHint: '外部观看'
  },
  onLoad(options) {
    if (!ensureRole('student')) return;
    const adminPreview = isRealAdmin();
    const app = getApp();
    const isDemoPreview = adminPreview && app.globalData.dataMode === 'demo';
    this.setData({
      isRealAdmin: adminPreview,
      isDemoPreview,
      canWriteStudentActions: !adminPreview || isDemoPreview,
      teacherId: options.teacherId || '',
      requestedBookingType: options.bookingType || '',
      scheduledAt: getDefaultScheduledAt()
    });
    this.loadDetail();
  },
  async resolveVideos(videos) {
    const cloudFileIds = (Array.isArray(videos) ? videos : [])
      .map(item => String((item && item.url) || ''))
      .filter(url => url.startsWith('cloud://'));
    const tempUrlByFileId = {};
    if (cloudFileIds.length) {
      try {
        const result = await wx.cloud.getTempFileURL({ fileList: [...new Set(cloudFileIds)] });
        (result.fileList || []).forEach(file => {
          if (file.fileID && file.tempFileURL) tempUrlByFileId[file.fileID] = file.tempFileURL;
        });
      } catch (error) {
        console.warn('[student video] failed to resolve cloud file URLs', error);
      }
    }
    return resolvePortfolioVideos(videos, tempUrlByFileId);
  },
  async loadDetail() {
    const res = await callCloud('student', { action: 'getTeacherDetail', teacherId: this.data.teacherId });
    if (res.ok && res.teacher) {
      const portfolioVideos = await this.resolveVideos(getPortfolioVideos(res.teacher));
      const [portfolioImages, displayVideos] = await Promise.all([
        resolveCloudMedia(res.teacher.portfolioImages || [], ['url']),
        resolveCloudMedia(portfolioVideos, ['coverUrl'])
      ]);
      const teacher = { ...res.teacher, portfolioImages, portfolioVideos: displayVideos };
      const firstSub = (res.teacher.subjects && res.teacher.subjects[0]) || '数学';
      const firstSlot = (res.teacher.availableSlots && res.teacher.availableSlots[0]) || '';
      const firstPkg = (res.activePackages && res.activePackages[0]) ? res.activePackages[0]._id : '';
      this.setData({
        teacher,
        canBook:res.canBook!==false,
        isFavorite:Boolean(res.isFavorite),
        isSelected:Boolean(res.isSelected),
        activePackages: res.activePackages || [],
        quota: res.quota || this.data.quota,
        selectedSubject: firstSub,
        selectedSlot: firstSlot,
        selectedPackageId: firstPkg,
        bookingType: this.data.requestedBookingType || (firstPkg ? 'formal' : (Number((res.quota || {}).trialQuota || 0) > 0 ? 'trial' : (Number((res.quota || {}).compTrialQuota || 0) > 0 ? 'comp_trial' : (Number((res.quota || {}).managementGiftQuota || 0) > 0 ? 'management_gift' : 'trial')))),
        videoPlatformHint: (portfolioVideos[0] && portfolioVideos[0].playable) ? '小程序内播放' : getVideoPlatformHint(portfolioVideos[0] || {url:res.teacher.videoUrl}),
        selectedVideo: portfolioVideos[0] || null
      });
    }
  },
  async onToggleFavoriteTeacher() {
    const result=await callCloud('student',{action:'toggleFavoriteTeacher',teacherId:this.data.teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'操作失败',icon:'none'});
    this.setData({isFavorite:Boolean(result.isFavorite)});
    wx.showToast({title:result.isFavorite?'已收藏老师':'已取消收藏',icon:'success'});
  },
  async onSelectTeacher() {
    if(!this.data.canBook)return wx.showToast({title:'该老师暂不可选择',icon:'none'});
    const result=await callCloud('student',{action:'selectTeacher',teacherId:this.data.teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'选择失败',icon:'none'});
    this.setData({isSelected:true});
    wx.showToast({title:'已选择该老师',icon:'success'});
  },
  async onClearSelectedTeacher() {
    const result=await callCloud('student',{action:'clearSelectedTeacher',teacherId:this.data.teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'取消失败',icon:'none'});
    this.setData({isSelected:false});
    wx.showToast({title:'已取消选择',icon:'success'});
  },
  onOpenVideoModal(e) {
    const videos = (this.data.teacher && this.data.teacher.portfolioVideos) || [];
    const videoId = e && e.currentTarget && e.currentTarget.dataset.id;
    const video = videos.find(item => item.id === videoId) || videos[0] || null;
    if (!video || !video.url) return;
    this.setData({
      showVideoModal: true,
      selectedVideo: video,
      videoPlatformHint: video.playable ? '小程序内播放' : getVideoPlatformHint(video)
    });
  },
  onCloseVideoModal() {
    this.setData({ showVideoModal: false });
  },
  noop() {},
  onCopyVideoLink() {
    const video = this.data.selectedVideo;
    if (!video || !video.url) return;
    const link = video.playUrl || video.url;
    const text = video.code ? `${link} 提取码：${video.code}` : link;
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({
          title: video.code ? '已复制链接与提取码' : '已复制视频链接',
          icon: 'success'
        });
        this.setData({ showVideoModal: false });
      }
    });
  },
  onPickSlot(e) {
    const slot = e.currentTarget.dataset.slot;
    this.setData({ selectedSlot: slot });
  },
  onSubjectChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ selectedSubject: this.data.teacher.subjects[idx] });
  },
  onTimeInput(e) {
    this.setData({ scheduledAt: e.detail.value });
  },
  onTypeChange(e) {
    this.setData({ bookingType: e.currentTarget.dataset.type });
  },
  onPackageChange(e) {
    this.setData({ selectedPackageId: e.currentTarget.dataset.id });
  },
  async onSubmitBooking() {
    const { teacherId, selectedSubject, bookingType, scheduledAt, selectedPackageId } = this.data;
    if (!this.data.canBook) return wx.showToast({title:'该老师当前暂不可预约',icon:'none'});
    if (bookingType === 'formal' && !selectedPackageId) {
      wx.showToast({ title: '请先选择正课课时包', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    const res = await callCloud('student', {
      action: 'createBooking',
      teacherId,
      subject: selectedSubject,
      type: bookingType,
      scheduledAt,
      packageId: bookingType === 'formal' ? selectedPackageId : ''
    });
    this.setData({ submitting: false });
    if (res.ok) {
      wx.showToast({ title: '预约已提交', icon: 'success' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/student/bookings/index' });
      }, 500);
    }
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  }
});
