import {privateQuestion} from './privacy';
import {documentReason} from './backupText';
import {isCurrency} from './money';
import {validDate} from './planner';

export type Agency = {legalName:string; licence:string};
export type AgencyDay = {date:string; destination:string; stops:string[]};
export const fieldLimits = {dates:80, group:80, priorities:600, budget:80, email:254};
export type AgencyField = keyof typeof fieldLimits;
export type AgencyFields = Record<AgencyField,string>;
export type AgencyRequest = AgencyFields & {agency:Agency; trip?:AgencyDay[]};

export function agencyIdentity(name:unknown, licence:unknown):Agency|undefined {
  const clean = (v:unknown, max:number) => typeof v==='string' && v.length<=max &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v) ? v.trim() : '';
  const legalName=clean(name,160), number=clean(licence,80);
  if(/[\p{L}\p{N}]/u.test(legalName)&&/[\p{L}\p{N}]/u.test(number))return {legalName,licence:number};
}

export const agencyFields=Object.keys(fieldLimits) as AgencyField[];

// A space or hyphen would let the privacy checks join numbers across a date.
// Keep compact, unseparated numbers for the stricter date-field check below.
function withoutSchedule(text:string){
  const date=(year:string,month:string,day:string)=>validDate(year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0'));
  return text.replace(/(?<!\d)(\d{4}|\d\d?)([-/.])(\d\d?)\2(\d{4}|\d\d?)(?!\d)/g,
    (all,a,_,b,c)=>(a.length===4&&c.length<=2?date(a,b,c):
      a.length<=2&&c.length===4&&(date(c,b,a)||date(c,a,b)))?'|':all)
    .replace(/(?<!\d)(\d{4})年(\d\d?)月(\d\d?)日/g,
      (all,y,m,d)=>date(y,m,d)?'|':all)
    .replace(/(?<!\d)(?:[01]?\d|2[0-3])(?::[0-5]\d(?::[0-5]\d)?(?!\d)|[点时][0-5]?\d分)/g,'|');
}

function travelDates(text:string){
  const match=/^(\d{8})\s*(?:[-–—~至到]|to)\s*(\d{8})$/i.exec(text);
  if(!match)return false;
  const iso=(part:string)=>part.slice(0,4)+'-'+part.slice(4,6)+'-'+part.slice(6);
  const start=iso(match[1]!),end=iso(match[2]!);
  return validDate(start)&&validDate(end)&&start<=end;
}

function budgetRange(text:string){
  let parts=text.split(/\s*(?:[-–—~至到]|to)\s*/i);
  const spaced=parts.length===1;
  if(spaced){
    const pair=/^((?:[A-Z]{3}|人民币|元|\p{Sc})?\s*\d{1,9}(?:\.\d{1,2})?)\s+(\d{1,9}(?:\.\d{1,2})?\s*(?:[A-Z]{3}|人民币|元|\p{Sc})?)$/iu.exec(text);
    if(!pair)return false;
    parts=[pair[1]!,pair[2]!];
  }
  if(parts.length!==2)return false;
  const amounts:number[]=[];
  let currency='';
  for(const part of parts){
    const match=/^([A-Z]{3}|人民币|元|\p{Sc})?\s*((?:\d{1,9}|\d{1,3}(?:[ ,]\d{3}){1,2})(?:\.\d{1,2})?)\s*([A-Z]{3}|人民币|元|\p{Sc})?$/iu.exec(part);
    if(!match||match[1]&&match[3])return false;
    const unit=(match[1]??match[3])?.toUpperCase();
    if(unit){
      if(currency&&unit!==currency)return false;
      if(/^[A-Z]{3}$/.test(unit)&&unit!=='RMB'&&!isCurrency(unit))return false;
      currency=unit;
    }
    amounts.push(Number(match[2]!.replace(/[ ,]/g,'')));
  }
  // Do not join two currency amounts for a card checksum. Unlabelled pairs
  // that could be payment numbers or a phone prefix and number stay private.
  if(!currency&&(spaced||text.replace(/\D/g,'').length>=13||/^\d{1,4}-\d{6,}$/.test(text)))return false;
  return amounts[0]!<=amounts[1]!;
}

export function fieldIssue(key:AgencyField,value:string){
  if(typeof value!=='string'||!value.trim()||value.length>fieldLimits[key])return 'required';
  if(key==='email'){
    const email=value.trim();
    if(!/^[^\s@<>(),;:"\\[\]]+@[^\s@]+\.[^\s@]+$/u.test(email)||/[\u0000-\u001f\u007f]/.test(value))return 'email';
    const [user,domain]=email.split('@');
    if(!user||user.length>64||user.startsWith('.')||user.endsWith('.')||user.includes('..')||
      !domain?.split('.').every(label=>/^[\p{L}\p{N}][\p{L}\p{N}-]{0,62}$/u.test(label)&&!label.endsWith('-')))return 'email';
  }else{
    const text=value.normalize('NFKC');
    if(/[@\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))return 'private';
    const remaining=withoutSchedule(text);
    const phone=/\+[\s(]*\d(?:[ ().-]*\d){7,}|\d(?:[ ().-]*\d){9,}/.test(remaining);
    if(privateQuestion(remaining)||phone||documentReason(remaining)){
      if(key==='dates'&&travelDates(text.trim()))return;
      if(key==='budget'&&budgetRange(text.trim()))return;
      return 'private';
    }
  }
}
