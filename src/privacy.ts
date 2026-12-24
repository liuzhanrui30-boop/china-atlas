// Catch likely private keys and long payment numbers before optional online requests.
// This is a best-effort reminder, never proof that text is safe to send.
export function looksPrivate(text:string){
  return /(?:\bsk-[\da-z_-]{15,}|[a-f\d]{64}|(?:\d[ -]?){13,19}|\b[A-Z]{1,2}\d{7,9}\b|[\u0000-\u0008\u000B\u000C\u000E-\u001F])/i.test(text.normalize('NFKC'));
}

// Also check each message in the short history, including pasted confirmations.
export function privateQuestion(text:string){
  const value=text.normalize('NFKC');
  const ref=/\b(?:booking|reservation|confirmation|order|ticket|flight)\s*(?:number|code|ref(?:erence)?|no\.?|#|id)\s*(?:is\s+)?[:#-]?\s*([a-z\d-]{4,})/i.exec(value)?.[1];
  return looksPrivate(value)||!!ref&&(/\d/.test(ref)||/^[A-Z]{5,}$/.test(ref))||
    /(?:订单号|预订号|订房号|确认码|取票码|预订编号)[为是:\s]*[a-z\d-]{4,}/i.test(value)||
    /\bhotel(?:'s)?\s+address\s*(?:is\b|:)|(?:酒店|住宿|宾馆)地址[为是:]|\b(?:private|booking|hotel)\s+notes?\s*:|(?:私人备注|预订备注):/i.test(value);
}
