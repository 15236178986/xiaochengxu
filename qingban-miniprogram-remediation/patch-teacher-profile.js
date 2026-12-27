const fs=require('node:fs');const p='miniprogram/pages/teacher/profile/index.js';let s=fs.readFileSync(p,'utf8');
s=s.replace("    videoCoverUrl: '',\n    uploadingPhoto", "    videoCoverUrl: '',\n    portfolioImages: [], portfolioVideos: [],\n    newVideoTitle: '', newVideoDescription: '', newVideoUrl: '', newVideoCode: '', newVideoDuration: '', newVideoCoverUrl: '',\n    uploadingPortfolioImages: false, uploadingPortfolioVideo: false, uploadingVideoCover: false,\n    uploadingPhoto");
s=s.replace("      const t = res.teacher;\n      this.setData({", `      const t = res.teacher;
      const portfolioImages = Array.isArray(t.portfolioImages) ? t.portfolioImages : (t.photoUrl ? [{id:'legacy-photo',url:t.photoUrl,title:'形象照',sortOrder:0}] : []);
      const portfolioVideos = Array.isArray(t.portfolioVideos) && t.portfolioVideos.length ? t.portfolioVideos : (t.videoUrl ? [{id:'legacy-video',title:t.videoTitle||'原试讲视频',description:'',url:t.videoUrl,code:t.videoCode||'',duration:t.videoDuration||'',coverUrl:t.videoCoverUrl||'',sortOrder:0}] : []);
      this.setData({`);
s=s.replace("        videoCoverUrl: t.videoCoverUrl || ''\n", "        videoCoverUrl: t.videoCoverUrl || '',\n        portfolioImages, portfolioVideos, photoUrl: (portfolioImages[0] && portfolioImages[0].url) || t.photoUrl || ''\n");
s=s.replace("            this.setData({ [targetField]: uploadRes.fileID, [loadingField]: false });", `            const patch = { [targetField]: uploadRes.fileID, [loadingField]: false };
            if (targetField === 'photoUrl') {
              const images = this.data.portfolioImages || [];
              patch.portfolioImages = [{id:'img_'+Date.now(),url:uploadRes.fileID,title:'主形象照',sortOrder:0}, ...images.filter(x=>x.url!==uploadRes.fileID)];
            }
            this.setData(patch);`);
s=s.replace("    this.setData({ photoUrl: '' });", "    this.setData({ photoUrl: '', portfolioImages: [] });");
s=s.replace("  async onSave() {", `  async onChoosePortfolioImages() {
    if (this.data.isRealAdmin) return wx.showToast({title:'管理员预览模式仅支持查看',icon:'none'});
    wx.chooseMedia({count:9,mediaType:['image'],sizeType:['compressed'],success:async r=>{
      const files=r.tempFiles||[]; if(!files.length)return;
      this.setData({uploadingPortfolioImages:true});
      try {
        const added=await Promise.all(files.map(async f=>{const ext=getExt(f.tempFilePath);const cloudPath='teacher-portfolio-images/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+ext;const up=await wx.cloud.uploadFile({cloudPath,filePath:f.tempFilePath});return {id:'img_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),url:up.fileID,title:'教学形象',sortOrder:0};}));
        const all=[...(this.data.portfolioImages||[]),...added].slice(0,12).map((x,i)=>({...x,sortOrder:i}));
        this.setData({portfolioImages:all,photoUrl:all[0]?all[0].url:''});wx.showToast({title:'图片已添加',icon:'success'});
      } catch(e){wx.showToast({title:'图片上传失败',icon:'none'});} finally {this.setData({uploadingPortfolioImages:false});}
    }});
  },
  onRemovePortfolioImage(e){const id=e.currentTarget.dataset.id;const images=(this.data.portfolioImages||[]).filter(x=>x.id!==id).map((x,i)=>({...x,sortOrder:i}));this.setData({portfolioImages:images,photoUrl:images[0]?images[0].url:''});},
  onSetPrimaryImage(e){const id=e.currentTarget.dataset.id;const a=[...(this.data.portfolioImages||[])],i=a.findIndex(x=>x.id===id);if(i>0){const [x]=a.splice(i,1);a.unshift(x);this.setData({portfolioImages:a.map((v,n)=>({...v,sortOrder:n})),photoUrl:a[0].url});}},
  onVideoInput(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
  onAddVideoLink(){const url=String(this.data.newVideoUrl||'').trim();if(!/^(cloud:\\/\\/|https?:\\/\\/)/i.test(url))return wx.showToast({title:'请输入有效视频链接',icon:'none'});this.appendPortfolioVideo(url);},
  appendPortfolioVideo(url,duration){const videos=[...(this.data.portfolioVideos||[])];videos.push({id:'video_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),title:this.data.newVideoTitle||'授课视频 '+(videos.length+1),description:this.data.newVideoDescription||'',url,code:this.data.newVideoCode||'',duration:duration||this.data.newVideoDuration||'',coverUrl:this.data.newVideoCoverUrl||'',sortOrder:videos.length});this.setData({portfolioVideos:videos,newVideoTitle:'',newVideoDescription:'',newVideoUrl:'',newVideoCode:'',newVideoDuration:'',newVideoCoverUrl:''});},
  onChoosePortfolioVideo(){if(this.data.isRealAdmin)return wx.showToast({title:'管理员预览模式仅支持查看',icon:'none'});wx.chooseMedia({count:1,mediaType:['video'],sourceType:['album','camera'],success:r=>{const f=r.tempFiles&&r.tempFiles[0];if(!f)return;this.setData({uploadingPortfolioVideo:true});const ext=(String(f.tempFilePath).match(/\\.[a-z0-9]+$/i)||['.mp4'])[0];wx.cloud.uploadFile({cloudPath:'teacher-portfolio-videos/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+ext,filePath:f.tempFilePath,success:u=>{this.appendPortfolioVideo(u.fileID,f.duration?Math.round(f.duration/60)+'分钟':'');wx.showToast({title:'视频已上传',icon:'success'});},fail:()=>wx.showToast({title:'视频上传失败',icon:'none'}),complete:()=>this.setData({uploadingPortfolioVideo:false})});}});},
  onVideoFieldInput(e){const {id,field}=e.currentTarget.dataset;const videos=(this.data.portfolioVideos||[]).map(v=>v.id===id?{...v,[field]:e.detail.value}:v);this.setData({portfolioVideos:videos});},
  onRemovePortfolioVideo(e){this.setData({portfolioVideos:(this.data.portfolioVideos||[]).filter(v=>v.id!==e.currentTarget.dataset.id).map((v,i)=>({...v,sortOrder:i}))});},
  onMovePortfolioVideo(e){const {id,dir}=e.currentTarget.dataset;const a=[...(this.data.portfolioVideos||[])],i=a.findIndex(v=>v.id===id),j=i+(dir==='up'?-1:1);if(i<0||j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];this.setData({portfolioVideos:a.map((v,n)=>({...v,sortOrder:n}))});},
  onChooseVideoCover(){this.uploadImage('teacher-video-covers','newVideoCoverUrl','uploadingVideoCover');},
  async onSave() {`);
s=s.replace("      videoCoverUrl: this.data.videoCoverUrl\n", `      videoCoverUrl: this.data.videoCoverUrl,
      portfolioImages: this.data.portfolioImages.length ? this.data.portfolioImages : (this.data.photoUrl ? [{id:'main-photo',url:this.data.photoUrl,title:'主形象照',sortOrder:0}] : []),
      portfolioVideos: this.data.portfolioVideos,
      photoUrl: this.data.portfolioImages[0] ? this.data.portfolioImages[0].url : this.data.photoUrl,
      videoTitle: this.data.portfolioVideos[0] ? this.data.portfolioVideos[0].title : '',
      videoUrl: this.data.portfolioVideos[0] ? this.data.portfolioVideos[0].url : '',
      videoCode: this.data.portfolioVideos[0] ? this.data.portfolioVideos[0].code : '',
      videoDuration: this.data.portfolioVideos[0] ? this.data.portfolioVideos[0].duration : '',
      videoCoverUrl: this.data.portfolioVideos[0] ? this.data.portfolioVideos[0].coverUrl : ''
`);
fs.writeFileSync(p,s);
