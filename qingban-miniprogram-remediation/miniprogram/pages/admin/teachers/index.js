const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');
const { resolveCloudMedia } = require('../../../utils/cloudMedia');

function decorateTeacher(teacher) {
  const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
  const specialties = Array.isArray(teacher.specialties) ? teacher.specialties : [];
  const grades = Array.isArray(teacher.grades) ? teacher.grades : [];
  const images = Array.isArray(teacher.portfolioImages) && teacher.portfolioImages.length
    ? teacher.portfolioImages : (teacher.photoUrl ? [{ id:'legacy-photo', url:teacher.photoUrl }] : []);
  const videos = Array.isArray(teacher.portfolioVideos) && teacher.portfolioVideos.length
    ? teacher.portfolioVideos : (teacher.videoUrl ? [{ id:'legacy-video', url:teacher.videoUrl }] : []);
  return {
    ...teacher,
    subjectsText: subjects.join(' / '),
    specialtiesText: specialties.join(' / ') || '未填写',
    publicSubjectsText: subjects.join(' / ') || '未填写',
    gradesText: grades.join(' / ') || '未填写',
    portfolioImageCount: images.length,
    portfolioVideoCount: videos.length,
    lifecycleStatusLabel: teacher.status === 'off' ? '已下架（仍合作）' : (teacher.status === 'voided' ? '已终止合作' : (teacher.status === 'deleted' ? '已删除' : '正常合作'))
  };
}

Page({
  data: {
    isRealAdmin: false,
    auditStatusMap: { approved: '已通过', pending: '待审核', rejected: '已驳回', off: '已下架' },
    filterTabs: [
      { key: 'all', label: '全部' },
      { key: 'approved', label: '已通过' },
      { key: 'pending', label: '待审核' },
      { key: 'off', label: '已下架' }
    ],
    activeFilter: 'all',
    workspace:'normal',
    workspaceTabs:[{key:'normal',label:'正常老师'},{key:'audit',label:'审核工作台'}],
    searchText: '',
    teachers: [],
    filteredTeachers: [],
    selected: null,
    detailModalVisible: false,
    activePanel: 'management',
    teacherPanelData: null,
    teacherPanelLoading: false,
    gradeInput: 'A',
    scoreInput: '88',
    evalNoteInput: '',
    vioMemo: '',
    giftQuotaInput: '1',
    giftGranting: false,
    giftGrantRequestId: '',
    giftGrantDelta: null,
    accountValidUntil: ''
  },
  onLoad(options) {
    this.dataModeOverride=options&&options.dataMode==='real'?'real':null;
    if (options && options.teacherId) this.pendingPanel = { teacherId: options.teacherId, panel: options.panel || 'management' };
  },
  onShow() {
    if (!ensureRole('admin')) return;
    this.setData({ isRealAdmin: isRealAdmin() });
    const target = this.pendingPanel;
    this.loadData().then(() => {
      if (!target) return;
      const teacher = this.data.teachers.find(item => item._id === target.teacherId);
      this.pendingPanel = null;
      if (teacher) this.openTeacherPanel(teacher, target.panel);
      else wx.showToast({ title: '教师记录不在当前数据模式', icon: 'none' });
    });
  },
  callAdmin(payload){const mode=this.dataModeOverride||(getApp().globalData.dataMode==='demo'?'demo':'real');return callCloud('admin',{...payload,dataMode:mode});},
  async loadData() {
    const res = await this.callAdmin({ action: 'getDashboard' });
    if (res.ok) {
      const list = (res.teachers || []).map(decorateTeacher);
      this.setData({ teachers: list }, () => this.applyFilter());
      if (this.data.selected) {
        const refreshed = list.find((t) => t._id === this.data.selected._id) || null;
        this.setData({ selected: refreshed, detailModalVisible: refreshed ? this.data.detailModalVisible : false, activePanel: refreshed ? this.data.activePanel : 'management' });
      }
      return true;
    }
    return false;
  },
  applyFilter() {
    const kw = String(this.data.searchText || '').trim().toLowerCase();
    const filterKey = this.data.activeFilter;
    const filtered = (this.data.teachers || []).filter((t) => {
      if(this.data.workspace==='normal' && t.auditStatus!=='approved')return false;
      if(this.data.workspace==='audit' && !['pending','rejected'].includes(t.auditStatus||'pending'))return false;
      if (filterKey !== 'all') {
        const st = t.auditStatus || 'pending';
        if (filterKey === 'off') {
          if (t.status !== 'off' && t.status !== 'voided' && st !== 'off' && st !== 'rejected' && !t.isBlacklisted) return false;
        } else if (st !== filterKey) {
          return false;
        }
      }
      if (kw) {
        const hay = [
          t.name || '',
          t.schoolTag || '',
          (t.subjects || []).join(' ')
        ].join(' ').toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    this.setData({ filteredTeachers: filtered });
  },
  onSearchInput(e) {
    this.setData({ searchText: e.detail.value }, () => this.applyFilter());
  },
  onClearSearch() {
    this.setData({ searchText: '' }, () => this.applyFilter());
  },
  onSelectWorkspace(e){this.setData({workspace:e.currentTarget.dataset.key,activeFilter:'all'},()=>this.applyFilter());},
  onSelectFilter(e) {
    this.setData({ activeFilter: e.currentTarget.dataset.key }, () => this.applyFilter());
  },
  openTeacherPanel(teacher, panel) {
    this.setData({
      selected: teacher,
      detailModalVisible: true,
      activePanel: panel || 'management',
      teacherPanelData: panel === 'data' ? this.data.teacherPanelData : null,
      gradeInput: (teacher.internal && teacher.internal.internalGrade) || 'A',
      scoreInput: String((teacher.internal && teacher.internal.internalScore) || 85),
      evalNoteInput: (teacher.internal && teacher.internal.trialEvalNote) || '',
      giftQuotaInput: '1',
      giftGrantRequestId: '',
      giftGranting: false,
      accountValidUntil: teacher.accountValidUntil || ''
    });
    if (panel === 'data') this.loadTeacherPanelData(teacher._id);
    if (panel === 'profile') this.loadTeacherProfileMedia(teacher);
  },
  onSelectTeacher(e) {
    if (this.data.giftGranting || this.data.giftGrantRequestId) return wx.showToast({ title: '请先确认上一次赠课发放结果', icon: 'none' });
    const id = e.currentTarget.dataset.id;
    const teacher = this.data.teachers.find((x) => x._id === id);
    if (teacher) this.openTeacherPanel(teacher, 'management');
  },
  onOpenTeacherPanel(e) {
    if (this.data.giftGranting || this.data.giftGrantRequestId) return wx.showToast({ title: '请先确认上一次赠课发放结果', icon: 'none' });
    const id = e.currentTarget.dataset.id;
    const panel = e.currentTarget.dataset.panel || 'management';
    const teacher = this.data.teachers.find((x) => x._id === id);
    if (!teacher) return;
    this.openTeacherPanel(teacher, panel);
  },
  onAccountValidUntilChange(e) { this.setData({ accountValidUntil:e.detail.value||'' }); },
  async onSetTeacherAccountAccess(e) {
    if(this.data.giftGranting)return;
    const selected=this.data.selected;
    const accessAction=e.currentTarget.dataset.action;
    if(!selected||!selected.userId)return wx.showToast({title:'教师账号关联信息缺失',icon:'none'});
    if(accessAction==='renew'&&!this.data.accountValidUntil)return wx.showToast({title:'请选择续期截止日期',icon:'none'});
    const disable=accessAction==='disable';
    const modal=await wx.showModal({title:disable?'停用教师账号':'恢复教师登录并续期',content:disable?'停用后禁止教师登录、冻结剩余正课课时并取消尚未开始的预约；已完成课程的回执与确认流程继续。':'恢复教师登录并恢复因账号停用冻结的剩余课时；已取消预约不会自动恢复。'});
    if(!modal.confirm)return;
    try{
      const result=await callCloud('admin',{action:'setAccountAccess',userId:selected.userId,accessAction,validUntil:this.data.accountValidUntil});
      if(!result.ok)throw new Error(result.message||'账号状态调整失败');
      wx.showToast({title:result.message||'账号状态已更新',icon:'success'});
      await this.loadData();
    }catch(error){wx.showModal({title:'操作失败',content:error.message||'请稍后重试',showCancel:false});}
  },
  onNavigateTeacherDetail(e){
    const id=this.data.selected&&this.data.selected._id;
    const type=e.currentTarget.dataset.type;
    const routes={profile:'/pages/admin/teachers/profile/index',courses:'/pages/admin/teachers/courses/index',receipts:'/pages/admin/teachers/receipts/index'};
    if(!id||!routes[type])return;
    const mode=this.dataModeOverride||(getApp().globalData.dataMode==='demo'?'demo':'real');
    wx.navigateTo({url:routes[type]+'?teacherId='+encodeURIComponent(id)+'&dataMode='+mode});
  },
  async loadTeacherProfileMedia(teacher) {
    const images = Array.isArray(teacher.portfolioImages) && teacher.portfolioImages.length
      ? teacher.portfolioImages
      : (teacher.photoUrl ? [{ id:'legacy-photo', url:teacher.photoUrl, title:'形象照' }] : []);
    const videos = Array.isArray(teacher.portfolioVideos) && teacher.portfolioVideos.length
      ? teacher.portfolioVideos
      : (teacher.videoUrl ? [{ id:'legacy-video', title:teacher.videoTitle || '原试讲视频', description:'', url:teacher.videoUrl, code:teacher.videoCode || '', duration:teacher.videoDuration || '' }] : []);
    const [displayImages, displayVideos] = await Promise.all([
      resolveCloudMedia(images, ['url']),
      resolveCloudMedia(videos, ['coverUrl'])
    ]);
    if (this.data.selected && this.data.selected._id === teacher._id && this.data.activePanel === 'profile') {
      this.setData({ selected: { ...this.data.selected, portfolioImages:displayImages, portfolioVideos:displayVideos } });
    }
  },
  async loadTeacherPanelData(teacherId) {
    this.setData({ teacherPanelLoading: true, teacherPanelData: null });
    const res = await this.callAdmin({ action: 'getTeacherPanelData', teacherId });
    if (this.data.selected && this.data.selected._id === teacherId && this.data.activePanel === 'data') {
      this.setData({ teacherPanelLoading: false, teacherPanelData: res.ok ? res : null });
      if (!res.ok) wx.showToast({ title: res.message || '教师数据读取失败', icon: 'none' });
    }
  },
  async onSetTeacherLifecycle(e) {
    if (this.data.giftGranting || this.data.giftGrantRequestId) return wx.showToast({ title: '请先确认上一次赠课发放结果', icon: 'none' });
    const lifecycleAction = e.currentTarget.dataset.action;
    const teacher = this.data.selected;
    if (!teacher || !lifecycleAction) return;
    const messages = {
      down: { title:'下架教师', content:'教师仍保留合作关系，但会从老师广场下架并暂停新派单；历史课程、课时包和记录不变。' },
      void: { title:'终止教师合作', content:'该教师合作关系将标记为终止，并停止新派单；历史课程、课时包和操作记录全部保留。' },
      restore: { title:'重新上架教师', content:'仅恢复正常合作且未被拉黑的教师；教师将重新进入老师广场并恢复派单。' },
      delete: { title:'删除误创建教师', content:'仅用于误创建教师资料。只要存在任何预约、课程或课时包记录，系统就会拒绝删除。删除采用软删除，数据库保留记录，不做物理删除。' }
    };
    const prompt = messages[lifecycleAction];
    if (!prompt) return;
    const modal = await wx.showModal({ title:prompt.title, content:prompt.content });
    if (!modal.confirm) return;
    const res = await callCloud('admin', { action:'setTeacherLifecycle', teacherId:teacher._id, lifecycleAction });
    if (!res.ok) return wx.showToast({ title:res.message || '教师状态更新失败', icon:'none' });
    wx.showToast({ title:res.message || '教师状态已更新', icon:'success' });
    if (lifecycleAction === 'delete') this.setData({ detailModalVisible:false, selected:null });
    this.loadData();
  },
  onCloseDetails() {
    if (this.data.giftGranting || this.data.giftGrantRequestId) return wx.showToast({ title: '请先确认上一次赠课发放结果', icon: 'none' });
    this.setData({ detailModalVisible: false, activePanel: 'management', teacherPanelData: null });
  },
  noop() {},
  onInput(e) {
    const field = e.currentTarget.dataset.field;
    const patch = { [field]: e.detail.value };
    if (field === 'giftQuotaInput') patch.giftGrantRequestId = '';
    this.setData(patch);
  },
  async onAudit(e) {
    const status = e.currentTarget.dataset.status;
    const res = await callCloud('admin', {
      action: 'auditTeacher',
      teacherId: this.data.selected._id,
      auditStatus: status,
      internalGrade: this.data.gradeInput,
      internalScore: Number(this.data.scoreInput || 0),
      trialEvalNote: this.data.evalNoteInput
    });
    if (res.ok) {
      wx.showToast({ title: '已更新审核与评级', icon: 'success' });
      this.loadData();
    }
  },
  async onGrantTeacherGift() {
    if (this.data.giftGranting) return;
    const teacherId = this.data.selected && this.data.selected._id;
    const delta = Number(this.data.giftQuotaInput || 0);
    if (!teacherId || !Number.isInteger(delta) || delta < 1 || delta > 200) return wx.showToast({ title: '请输入1至200的整数额度', icon: 'none' });
    if (this.data.giftGrantRequestId && Number(this.data.giftGrantDelta) !== delta) return wx.showToast({ title: '上次发放结果待确认，请按原数量重试', icon: 'none' });
    const requestId = this.data.giftGrantRequestId || ('ag_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10));
    this.setData({ giftGranting: true, giftGrantRequestId: requestId, giftGrantDelta: delta });
    try {
      const r = await callCloud('admin', { action: 'adjustTeacherGiftQuota', teacherId, delta, requestId, reason: '管理员分配老师赠课额度' });
      if (r.ok) {
        const refreshed = await this.loadData();
        if (refreshed) {
          this.setData({ giftGrantRequestId: '', giftGrantDelta: null });
          wx.showToast({ title: r.alreadyApplied ? '该次发放已完成' : '赠课额度已发放', icon: 'success' });
        } else {
          wx.showToast({ title: '发放已提交，页面刷新失败；可重试同一请求核对，不会重复增加额度', icon: 'none' });
        }
      } else {
        this.setData({ giftGrantRequestId: '', giftGrantDelta: null });
        wx.showToast({ title: r.message || '发放失败，请重试', icon: 'none' });
      }
    } catch (error) {
      wx.showToast({ title: error.message || '发放失败，请重试', icon: 'none' });
    } finally {
      this.setData({ giftGranting: false });
    }
  },
  async onViolation(e) {
    const vType = e.currentTarget.dataset.type;
    const res = await callCloud('admin', {
      action: 'recordViolation',
      teacherId: this.data.selected._id,
      violationType: vType,
      memo: this.data.vioMemo
    });
    if (res.ok) {
      wx.showModal({ title: '违约处置已记录', content: res.message, showCancel: false });
      this.setData({ vioMemo: '',
    giftQuotaInput: '1' });
      this.loadData();
    }
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onCopyProfileVideo(e) {
    const text = e.currentTarget.dataset.text || '';
    if (!text) return;
    wx.setClipboardData({ data:text, success:()=>wx.showToast({ title:'已复制视频链接', icon:'success' }) });
  },
  onPreviewPublicProfile() {
    const target = this.data.selected;
    if (!target || !target._id) return wx.showToast({ title: '请先选择要预览的教师', icon: 'none' });
    const app = getApp();
    app.globalData.previewTeacherId = target._id;
    app.globalData.previewRole = 'teacher';
    wx.reLaunch({ url: '/pages/teacher/profile/index' });
  },
  onSwitchRole(e) {
    const role = e.currentTarget.dataset.role;
    const app = getApp();
    if (role === 'teacher') {
      const target = this.data.selected;
      if (!target || !target._id) return wx.showToast({ title: '请先打开一位教师的详情，再进入教师端预览', icon: 'none' });
      app.globalData.previewTeacherId = target._id;
    }
    app.switchViewRole(role);
  }
});
