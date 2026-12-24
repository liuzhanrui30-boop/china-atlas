export async function sendFile(name:string, content:string, calendar:boolean) {
  const blob = new Blob([content],{type:calendar?'text/calendar;charset=utf-8':'text/html;charset=utf-8'});
  download(name+(calendar?'.ics':'.html'),blob);
}
export async function saveAccountData(content:string){
  download('china-atlas.json',new Blob([content],{type:'application/json;charset=utf-8'}));
}
export async function savePassImage(name:string,base64:string){
  const bytes=Uint8Array.from(atob(base64),s=>s.charCodeAt(0));
  download(name+'.png',new Blob([bytes],{type:'image/png'}));
}
function download(name:string,blob:Blob){
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.rel='noopener';
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(href),60000); }
}
