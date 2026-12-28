const HOUR=3600000;
const DAY=86400000;
function validMs(value){if(!value)return null;const ms=Date.parse(value);return Number.isFinite(ms)?ms:null;}
function getReplayExpiryMs(record){
  const row=record||{};
  const scheduledMs=validMs(row.scheduledAt);
  if(scheduledMs===null)return null;
  const rawDuration=Number(row.durationHours||1);
  const durationHours=Number.isFinite(rawDuration)?Math.max(0.25,rawDuration):1;
  return scheduledMs+durationHours*HOUR+7*DAY;
}
module.exports={getReplayExpiryMs};
