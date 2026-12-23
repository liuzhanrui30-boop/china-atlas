export const reasons = ['inaccurate', 'unsafe', 'offensive', 'privacy', 'other'] as const;
export type Reason = typeof reasons[number];
export type ReportSubject = {answer:string} | {media:string};

// Only the selected content and the reason cross the wire. No chat, draft,
// account, author, photo bytes, cookies or referring page.
export async function sendReport(endpoint:string, subject:ReportSubject, reason:Reason, request=fetch) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try {
    const payload='answer' in subject ? {answer:subject.answer,reason} : {media:subject.media,reason};
    const response=await request(endpoint,{
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
      credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store', signal:controller.signal,
    });
    if(!response.ok)throw Error('report');
    const result=await response.json();
    if(typeof result?.receipt!=='string'||!/^[a-f0-9]{64}$/.test(result.receipt))throw Error('receipt');
    return result.receipt as string;
  } finally { clearTimeout(timer); }
}
