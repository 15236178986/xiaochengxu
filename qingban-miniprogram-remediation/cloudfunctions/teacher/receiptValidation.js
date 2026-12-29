const {normalizeExternalLink,extractShareCode,detectProvider}=require('./linkProviders');
const REQUIRED_FIELDS=[
 ['dateDuration','上课日期与时长'],
 ['knowledgePoints','课堂信息/本节知识点'],
 ['performanceNote','课堂反馈补充说明'],
 ['weakPoints','学生薄弱点'],
 ['homework','课后作业'],
 ['nextPlan','下次教学计划']
];
function normalizeLessonReceipt(input){
 if(!input||typeof input!=='object')throw new Error('请完整填写课堂回执');
 const missing=REQUIRED_FIELDS.filter(([key])=>!String(input[key]||'').trim()).map(([,label])=>label);
 if(!Array.isArray(input.performanceTags)||input.performanceTags.length===0)missing.push('课堂表现标签');
 const replayLink=normalizeExternalLink(input.replayLink);
 if(!replayLink)missing.push('有效的腾讯会议/网盘回放链接');
 if(missing.length)throw new Error('以下回执项目为必填项：'+missing.join('、'));
 const provider=detectProvider(replayLink);
 const allowedProviders=new Set(['tencent_meeting','baidu_pan','aliyun_pan','quark_pan','weiyun','tianyi_pan','lanzou','pan_115']);
 if(!allowedProviders.has(provider.key))throw new Error('回放链接仅支持腾讯会议或已配置的网盘平台');
 return {
  ...input,
  dateDuration:String(input.dateDuration||'').trim(),
  knowledgePoints:String(input.knowledgePoints).trim(),
  performanceTags:[...new Set(input.performanceTags.map(value=>String(value||'').trim()).filter(Boolean))],
  performanceNote:String(input.performanceNote).trim(),
  weakPoints:String(input.weakPoints).trim(),
  homework:String(input.homework).trim(),
  nextPlan:String(input.nextPlan).trim(),
  replayLink,
  replayCode:String(input.replayCode||extractShareCode(input.replayLink)).trim(),
  linkProvider:provider.key,
  linkLabel:provider.label
 };
}
module.exports={REQUIRED_FIELDS,normalizeLessonReceipt};
