// Optional backup has a different destination and consent from Helper and
// translation. Their more restrictive checks remain in privacy.ts.
export type Reason='passport'|'id'|'payment'|'private';
const weights=[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2];
function chineseID(s:string){
  const sum=weights.reduce((total,w,i)=>total+w*Number(s[i]),0);
  return '10X98765432'[sum%11]===s[17]?.toUpperCase();
}
function luhn(digits:string){
  let sum=0;
  for(let i=digits.length-1;i>=0;i--){
    const n=Number(digits[i])*((digits.length-i)%2?1:2);
    sum+=n>9?n-9:n;
  }
  return sum%10===0;
}

// Only for newly generated IDs. A letter outside hexadecimal breaks both
// key-shaped hashes and digit runs that the payment check joins across hyphens.
export function groupGeneratedId(value:string){
  return value.replaceAll('-','').match(/.{1,8}/g)!.join('z');
}

export function documentReason(text:string):Reason|undefined{
  const s=text.normalize('NFKC');
  // Credentials must still be detected in a note that also mentions a document.
  if(/\bsk-[\da-z_-]{15,}|[a-f\d]{64}|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i.test(s))return 'private';
  // Require a value, so reminders such as "bring your passport" are fine.
  const labels=/(?:\b(passport|national id|identity card|id(?: card)?|document (?:no\.?|number))(?=\b|\d)|(护照|身份证|证件))\s*(?:number\b|no\.?|号码?|编号)?\s*(?:is\b|为|是)?\s*[:#=-]?\s*([a-z]\s+\d+|[a-z0-9][a-z0-9-]*)/gi;
  for(const match of s.matchAll(labels)){
    const value=match[3]!;
    if(/\d/.test(value)||/^[A-Z]{4,}$/.test(value))
      return /passport|护照/i.test(match[1]??match[2]!)?'passport':'id';
  }
  if(/(?:^|[^a-z0-9])[a-z]\d{8}(?![a-z0-9])/i.test(s))return 'passport';
  for(const match of s.matchAll(/(?:^|\D)(\d{17}[\dx])(?!\d)/gi)){
    if(chineseID(match[1]!))return 'id';
  }
  for(const [number] of s.matchAll(/\+?\d(?:[ -]?\d)*/g)){
    const digits=number.replace(/\D/g,'');
    if(number.startsWith('+')&&digits.length<=15)continue;
    if(digits.length>=13&&digits.length<=19&&luhn(digits))return 'payment';
  }
}

export const numberWarning=(zh:boolean)=>zh?'请移除证件号或支付号码。':'Remove ID, passport or payment numbers.';
