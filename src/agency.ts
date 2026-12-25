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

// The general privacy check joins long digit runs across spaces and hyphens.
// Only recognise a complete range in its own field. Never strip digits out of
// a longer message before checking it for private details.
function travelDates(text:string){
  const compact=text.replace(/(\d{4})([-/.])(\d\d?)\2(\d\d?)/g,
    (_,year,separator,month,day)=>year+month.padStart(2,'0')+day.padStart(2,'0'));
  const match=/^(\d{8})\s*(?:[-–—~至到]|to)\s*(\d{8})$/i.exec(compact);
  if(!match)return false;
  const iso=(part:string)=>part.slice(0,4)+'-'+part.slice(4,6)+'-'+part.slice(6);
  const start=iso(match[1]!),end=iso(match[2]!);
  return validDate(start)&&validDate(end)&&start<=end;
}

function budgetRange(text:string){
  const parts=text.split(/\s*(?:[-–—~至到]|to)\s*/i);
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
  if(!currency&&(text.replace(/\D/g,'').length>=13||/^\d{1,4}-\d{6,}$/.test(text)))return false;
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
    const phone=/\+[\s(]*\d(?:[ ().-]*\d){7,}|\d(?:[ ().-]*\d){9,}/.test(text);
    if(/[@\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))return 'private';
    if(privateQuestion(text)||phone||documentReason(text)){
      if(key==='dates'&&travelDates(text.trim()))return;
      if(key==='budget'&&budgetRange(text.trim()))return;
      return 'private';
    }
  }
}
