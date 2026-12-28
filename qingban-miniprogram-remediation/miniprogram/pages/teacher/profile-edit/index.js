const {callCloud,ensureRole,isRealAdmin}=require('../../../utils/api');
const { normalizeExternalLink, extractShareCode, detectProvider } = require('../../../utils/linkProviders');
const { resolveCloudMedia } = require('../../../utils/cloudMedia');
function getExt(filePath){const m=String(filePath||'').match(/\.(jpg|jpeg|png|webp)$/i);return m?m[0].toLowerCase():'.jpg';}
Page({
 data:{isRealAdmin:false,isDemoPreview:false,canEditProfile:false,schoolTag:'',gradeYear:'',education:'',degree:'',teachingExperience:'',specialtiesText:'',subjectsText:'',gradesText:'',tagline:'',bio:'',slotsText:'',highlightsText:'',themeColor:'#0F766E',colors:['#0F766E','#0D9488','#14B8A6','#0369A1'],photoUrl:'',videoTitle:'',videoUrl:'',videoCode:'',videoDuration:'',videoCoverUrl:'',portfolioImages:[],portfolioVideos:[],newVideoTitle:'',newVideoDescription:'',newVideoUrl:'',newVideoCode:'',newVideoDuration:'',newVideoCoverUrl:'',uploadingPhoto:false,uploadingCover:false,uploadingPortfolioImages:false,uploadingVideoCover:false,saving:false,profileLoadError:''},
 onShow(){
  if(!ensureRole('teacher'))return;
  const app=getApp();
  const adminPreview=isRealAdmin();
  const isDemoPreview=adminPreview&&app.globalData.dataMode==='demo';
  if(adminPreview&&!isDemoPreview){
    wx.showModal({title:'当前为只读预览',content:'管理员真实数据预览为只读模式，不能进入编辑页面。',showCancel:false,success:()=>wx.navigateBack({delta:1})});
    return;
  }
  if(adminPreview&&!app.globalData.previewTeacherId){
    wx.showModal({title:'未选择教师',content:'请先在教师管理中选择一位教师。',showCancel:false,success:()=>wx.reLaunch({url:'/pages/admin/teachers/index'})});
    return;
  }
  this.setData({isRealAdmin:adminPreview,isDemoPreview,canEditProfile:true,profileLoadError:''});
  return this.loadProfile();
 },
 async loadProfile(){const r=await callCloud('teacher',{action:'getDashboard'});if(!r.ok||!r.teacher){this.setData({profileLoadError:r.message||'未能读取当前教师资料，请返回教师管理重新选择教师'});return;}const t=r.teacher;this.setData({profileLoadError:''});const images=Array.isArray(t.portfolioImages)&&t.portfolioImages.length?t.portfolioImages:(t.photoUrl?[{id:'legacy-photo',url:t.photoUrl,title:'形象照',sortOrder:0}]:[]);const videos=Array.isArray(t.portfolioVideos)&&t.portfolioVideos.length?t.portfolioVideos:(t.videoUrl?[{id:'legacy-video',title:t.videoTitle||'原试讲视频',description:'',url:t.videoUrl,code:t.videoCode||'',duration:t.videoDuration||'',coverUrl:t.videoCoverUrl||'',sortOrder:0}]:[]);const [displayImages,displayVideos]=await Promise.all([resolveCloudMedia(images,['url']),resolveCloudMedia(videos,['coverUrl'])]);this.setData({schoolTag:t.schoolTag||'',gradeYear:t.gradeYear||'',education:t.education||'',degree:t.degree||'',teachingExperience:t.teachingExperience||'',specialtiesText:(t.specialties||[]).join('，'),subjectsText:(t.subjects||[]).join('，'),gradesText:(t.grades||[]).join('，'),tagline:t.tagline||'',bio:t.bio||'',slotsText:(t.availableSlots||[]).join('，'),highlightsText:(t.highlights||[]).join('，'),themeColor:t.themeColor||'#0F766E',portfolioImages:displayImages,portfolioVideos:displayVideos,photoUrl:images[0]?.url||t.photoUrl||'',videoTitle:videos[0]?.title||'',videoUrl:videos[0]?.url||'',videoCode:videos[0]?.code||'',videoDuration:videos[0]?.duration||'',videoCoverUrl:videos[0]?.coverUrl||''});},
 onInput(e){if(!this.data.canEditProfile)return;this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
 onPickColor(e){if(!this.data.canEditProfile)return;this.setData({themeColor:e.currentTarget.dataset.color});},
 uploadImage(folder,targetField,loadingField){if(!this.data.canEditProfile)return wx.showToast({title:'当前账号无权编辑教师资料',icon:'none'});wx.chooseMedia({count:1,mediaType:['image'],sizeType:['compressed'],success:r=>{const f=r.tempFiles&&r.tempFiles[0];if(!f)return;const cloudPath=`${folder}/${Date.now()}-${Math.random().toString(36).slice(2,8)}${getExt(f.tempFilePath)}`;this.setData({[loadingField]:true});wx.cloud.uploadFile({cloudPath,filePath:f.tempFilePath,success:async u=>{const patch={[targetField]:u.fileID,[loadingField]:false};if(targetField==='photoUrl'){const old=this.data.portfolioImages||[];const resolved=await resolveCloudMedia([{id:'img_'+Date.now(),url:u.fileID,title:'主形象照',sortOrder:0}],['url']);patch.portfolioImages=[...resolved,...old.filter(x=>x.url!==u.fileID)];}this.setData(patch);wx.showToast({title:'上传成功，请记得保存',icon:'success'});},fail:()=>{this.setData({[loadingField]:false});wx.showToast({title:'上传失败，请稍后重试',icon:'none'});}});}});},
 onChoosePhoto(){this.uploadImage('teacher-photos','photoUrl','uploadingPhoto');},
 onRemovePhoto(){if(!this.data.canEditProfile)return;this.setData({photoUrl:'',portfolioImages:[]});},
 onChooseCover(){this.uploadImage('teacher-covers','videoCoverUrl','uploadingCover');},
 onRemoveCover(){if(!this.data.canEditProfile)return;this.setData({videoCoverUrl:''});},
 splitTags(s){return String(s||'').split(/[,，]/).map(x=>x.trim()).filter(Boolean);},
 async onChoosePortfolioImages(){if(!this.data.canEditProfile)return wx.showToast({title:'当前账号无权编辑教师资料',icon:'none'});const current=this.data.portfolioImages||[],remaining=12-current.length;if(remaining<=0)return wx.showToast({title:'最多添加12张形象图片',icon:'none'});wx.chooseMedia({count:remaining,mediaType:['image'],sizeType:['compressed'],success:async r=>{const files=(r.tempFiles||[]).slice(0,remaining);if(!files.length)return;this.setData({uploadingPortfolioImages:true});try{const added=await Promise.all(files.map(async f=>{const ext=getExt(f.tempFilePath);const cloudPath='teacher-portfolio-images/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+ext;const u=await wx.cloud.uploadFile({cloudPath,filePath:f.tempFilePath});return{id:'img_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),url:u.fileID,title:'教学形象',sortOrder:0};}));const resolved=await resolveCloudMedia(added,['url']);const all=[...current,...resolved].map((x,i)=>({...x,sortOrder:i}));this.setData({portfolioImages:all,photoUrl:all[0]?.url||''});wx.showToast({title:'图片已添加',icon:'success'});}catch(e){wx.showToast({title:'图片上传失败',icon:'none'});}finally{this.setData({uploadingPortfolioImages:false});}}});},
 onImageFieldInput(e){if(!this.data.canEditProfile)return;const {id,field}=e.currentTarget.dataset;this.setData({portfolioImages:(this.data.portfolioImages||[]).map(item=>item.id===id?{...item,[field]:e.detail.value}:item)});},
 onRemovePortfolioImage(e){if(!this.data.canEditProfile)return;const a=(this.data.portfolioImages||[]).filter(x=>x.id!==e.currentTarget.dataset.id).map((x,i)=>({...x,sortOrder:i}));this.setData({portfolioImages:a,photoUrl:a[0]?.url||''});},
 onSetPrimaryImage(e){if(!this.data.canEditProfile)return;const a=[...(this.data.portfolioImages||[])],i=a.findIndex(x=>x.id===e.currentTarget.dataset.id);if(i>0){const [v]=a.splice(i,1);a.unshift(v);this.setData({portfolioImages:a.map((x,n)=>({...x,sortOrder:n})),photoUrl:a[0].url});}},
 onVideoInput(e){if(!this.data.canEditProfile)return;this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
 onAddVideoLink(){const raw=String(this.data.newVideoUrl||'').trim();const url=normalizeExternalLink(raw);if(!url)return wx.showToast({title:'请粘贴腾讯会议或网盘分享链接',icon:'none'});const code=this.data.newVideoCode||extractShareCode(raw);this.setData({newVideoUrl:url,newVideoCode:code},()=>this.appendPortfolioVideo(url));},
 appendPortfolioVideo(url,duration){const a=[...(this.data.portfolioVideos||[])];if(a.length>=20){wx.showToast({title:'最多添加20条授课视频',icon:'none'});return;}const provider=detectProvider(url);a.push({id:'video_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),title:this.data.newVideoTitle||'授课视频 '+(a.length+1),description:this.data.newVideoDescription||'',url,linkProvider:provider.key,linkLabel:provider.label,code:this.data.newVideoCode||extractShareCode(url),duration:duration||this.data.newVideoDuration||'',coverUrl:this.data.newVideoCoverUrl||'',sortOrder:a.length});this.setData({portfolioVideos:a,newVideoTitle:'',newVideoDescription:'',newVideoUrl:'',newVideoCode:'',newVideoDuration:'',newVideoCoverUrl:''});},
 onVideoFieldInput(e){if(!this.data.canEditProfile)return;const {id,field}=e.currentTarget.dataset;const raw=String(e.detail.value||'');this.setData({portfolioVideos:(this.data.portfolioVideos||[]).map(v=>{if(v.id!==id)return v;if(field!=='url')return {...v,[field]:e.detail.value};const normalized=normalizeExternalLink(raw);const provider=detectProvider(normalized||raw);return {...v,url:normalized||raw,linkProvider:provider.key,linkLabel:provider.label,code:v.code||extractShareCode(raw)};})});},
 onRemovePortfolioVideo(e){if(!this.data.canEditProfile)return;this.setData({portfolioVideos:(this.data.portfolioVideos||[]).filter(v=>v.id!==e.currentTarget.dataset.id).map((v,i)=>({...v,sortOrder:i}))});},
 onMovePortfolioVideo(e){if(!this.data.canEditProfile)return;const {id,dir}=e.currentTarget.dataset,a=[...(this.data.portfolioVideos||[])],i=a.findIndex(v=>v.id===id),j=i+(dir==='up'?-1:1);if(i<0||j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];this.setData({portfolioVideos:a.map((v,n)=>({...v,sortOrder:n}))});},
 onChooseVideoCover(){this.uploadImage('teacher-video-covers','newVideoCoverUrl','uploadingVideoCover');},
 async onSave(){
  if(!this.data.canEditProfile)return wx.showToast({title:'当前页面未开启资料编辑权限',icon:'none'});
  
  if(this.data.saving)return;
  this.setData({saving:true});
  try{
    const images=this.data.portfolioImages.length?this.data.portfolioImages:(this.data.photoUrl?[{id:'main-photo',url:this.data.photoUrl,title:'主形象照',sortOrder:0}]:[]);
    const videos=this.data.portfolioVideos||[];
    const firstImage=images[0]||{},firstVideo=videos[0]||{};
    const r=await callCloud('teacher',{action:'updateProfile',schoolTag:this.data.schoolTag,gradeYear:this.data.gradeYear,education:this.data.education,degree:this.data.degree,teachingExperience:this.data.teachingExperience,specialties:this.splitTags(this.data.specialtiesText),subjects:this.splitTags(this.data.subjectsText),grades:this.splitTags(this.data.gradesText),tagline:this.data.tagline,bio:this.data.bio,availableSlots:this.splitTags(this.data.slotsText),highlights:this.splitTags(this.data.highlightsText),themeColor:this.data.themeColor,portfolioImages:images,portfolioVideos:videos,photoUrl:firstImage.url||'',videoTitle:firstVideo.title||'',videoUrl:firstVideo.url||'',videoCode:firstVideo.code||'',videoDuration:firstVideo.duration||'',videoCoverUrl:firstVideo.coverUrl||''});
    if(r.ok){wx.showToast({title:'资料已保存',icon:'success'});wx.navigateBack({delta:1});}
    else wx.showModal({title:'保存失败',content:r.message||'服务器未能保存资料，请稍后重试',showCancel:false});
  }catch(error){
    wx.showModal({title:'保存失败',content:error.message||'网络异常，资料未能保存',showCancel:false});
  }finally{this.setData({saving:false});}
 },
 onCancel(){wx.navigateBack({delta:1});},
 goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});}
});
