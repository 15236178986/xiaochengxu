const fs=require('node:fs');const p='cloudfunctions/teacher/index.js';let s=fs.readFileSync(p,'utf8');
s=s.replace('portfolioImages, portfolioVideos, portfolioImages, portfolioVideos','portfolioImages, portfolioVideos');
const raw=`      const rawImages = Array.isArray(portfolioImages) ? portfolioImages.slice(0,12) : undefined;
      const rawVideos = Array.isArray(portfolioVideos) ? portfolioVideos.slice(0,20) : undefined;
      if (rawImages && rawImages.some(x => x && x.url && !cleanUrl(x.url))) return {ok:false,message:'形象图片地址无效，请重新上传'};
      if (rawVideos && rawVideos.some(x => x && x.url && !cleanUrl(x.url))) return {ok:false,message:'授课视频地址无效，请重新上传或检查链接'};
      if (rawVideos && rawVideos.some(x => x && x.coverUrl && !cleanUrl(x.coverUrl))) return {ok:false,message:'视频封面地址无效，请重新上传'};
`;
s=s.replace(raw+raw,raw);
const portfolio=`      if (rawImages) {
        updateData.portfolioImages = rawImages.filter(x => x && cleanUrl(x.url)).map((x,i)=>({id:cleanStr(x.id,80)||'img_'+i,url:cleanUrl(x.url),title:cleanStr(x.title,80),sortOrder:Number.isFinite(Number(x.sortOrder))?Number(x.sortOrder):i,updatedAt:nowIso}));
        updateData.photoUrl = updateData.portfolioImages[0] ? updateData.portfolioImages[0].url : '';
      }
      if (rawVideos) {
        updateData.portfolioVideos = rawVideos.filter(x => x && cleanUrl(x.url)).map((x,i)=>({id:cleanStr(x.id,80)||'video_'+i,title:cleanStr(x.title,80)||'授课视频 '+(i+1),description:cleanStr(x.description,500),url:cleanUrl(x.url),code:cleanStr(x.code,30),duration:cleanStr(x.duration,30),coverUrl:cleanUrl(x.coverUrl),sortOrder:Number.isFinite(Number(x.sortOrder))?Number(x.sortOrder):i,updatedAt:nowIso}));
        const first = updateData.portfolioVideos[0] || {};
        updateData.videoTitle=first.title||''; updateData.videoUrl=first.url||''; updateData.videoCode=first.code||''; updateData.videoDuration=first.duration||''; updateData.videoCoverUrl=first.coverUrl||'';
      }
`;
s=s.replace(portfolio+portfolio,portfolio);
s=s.replace('if (photoUrl !== undefined) updateData.photoUrl', 'if (photoUrl !== undefined && !rawImages) updateData.photoUrl').replace('if (videoTitle !== undefined) updateData.videoTitle','if (videoTitle !== undefined && !rawVideos) updateData.videoTitle').replace('if (videoUrl !== undefined) updateData.videoUrl','if (videoUrl !== undefined && !rawVideos) updateData.videoUrl').replace('if (videoCode !== undefined) updateData.videoCode','if (videoCode !== undefined && !rawVideos) updateData.videoCode').replace('if (videoDuration !== undefined) updateData.videoDuration','if (videoDuration !== undefined && !rawVideos) updateData.videoDuration').replace('if (videoCoverUrl !== undefined) updateData.videoCoverUrl','if (videoCoverUrl !== undefined && !rawVideos) updateData.videoCoverUrl');
fs.writeFileSync(p,s);
