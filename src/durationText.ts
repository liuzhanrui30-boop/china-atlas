// Keep minute counts intact in saved plans, exports and editable fields.
export function durationText(minutes:number,zh:boolean,printing=false){
  const hours=Math.floor(minutes/60);
  const mins=(value:number)=>value+(zh?' 分钟':' min');
  if(!hours||printing)return mins(minutes);
  return hours+(zh?' 小时':' hr')+(minutes%60?' '+mins(minutes%60):'');
}

// Older trips include the original English rail estimate. Format at display time.
export function railDuration(estimate:string,zh:boolean){
  const range=/^(?:about |约 )(\d+)–(\d+)(?: minutes| 分钟)$/.exec(estimate);
  if(!range||Number(range[2])<60)return estimate;
  return (zh?'约 ':'about ')+durationText(Number(range[1]),zh)+' – '+durationText(Number(range[2]),zh);
}
