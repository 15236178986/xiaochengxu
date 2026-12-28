const DAY_MS=86400000;
const HOUR_MS=3600000;
function parseMs(value){
  if(value===null||value===undefined||value==='')return null;
  if(value instanceof Date)return Number.isFinite(value.getTime())?value.getTime():null;
  if(typeof value==='number')return Number.isFinite(value)?value:null;
  const parsed=Date.parse(value);
  return Number.isFinite(parsed)?parsed:null;
}
function getRecordedLessonCompletedAt(record){
  const booking=record||{};
  for(const value of [booking.lessonCompletedAt,booking.submittedAt,booking.completedAt,booking.consumedAt]){
    const ms=parseMs(value);
    if(ms!==null)return new Date(ms).toISOString();
  }
  return '';
}
function getLessonCompletedAt(record){
  const booking=record||{};
  for(const value of [booking.lessonCompletedAt,booking.submittedAt,booking.completedAt]){
    const ms=parseMs(value);
    if(ms!==null)return new Date(ms).toISOString();
  }
  const scheduled=parseMs(booking.scheduledAt);
  if(scheduled!==null){
    const rawDuration=Number(booking.durationHours||1);
    const duration=Number.isFinite(rawDuration)&&rawDuration>0?Math.max(0.25,rawDuration):1;
    return new Date(scheduled+duration*HOUR_MS).toISOString();
  }
  const consumed=parseMs(booking.consumedAt);
  return consumed===null?'':new Date(consumed).toISOString();
}
function getReplayWindow(record,nowValue){
  const completedAt=getLessonCompletedAt(record);
  const completedMs=parseMs(completedAt);
  if(completedMs===null)return{completedAt:'',expiryAt:'',expiryMs:null,expired:false,unknown:true};
  const expiryMs=completedMs+7*DAY_MS;
  const nowMs=parseMs(nowValue===undefined?Date.now():nowValue);
  return{completedAt,expiryAt:new Date(expiryMs).toISOString(),expiryMs,expired:nowMs!==null&&nowMs>=expiryMs,unknown:false};
}
module.exports={DAY_MS,HOUR_MS,parseMs,getRecordedLessonCompletedAt,getLessonCompletedAt,getReplayWindow};
