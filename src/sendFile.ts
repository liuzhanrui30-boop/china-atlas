export async function sendFile(name:string, content:string, calendar:boolean) {
  const blob = new Blob([content],{type:calendar?'text/calendar;charset=utf-8':'text/html;charset=utf-8'});
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name+(calendar?'.ics':'.html');
  link.rel='noopener';
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(href),60000); }
}
