import {privateQuestion} from './privacy';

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
export function fieldIssue(key:AgencyField,value:string){
  if(typeof value!=='string'||!value.trim()||value.length>fieldLimits[key])return 'required';
  if(key==='email'){
    const email=value.trim();
    if(!/^[^\s@<>(),;:"\\[\]]+@[^\s@]+\.[^\s@]+$/u.test(email)||/[\u0000-\u001f\u007f]/.test(value))return 'email';
    const [user,domain]=email.split('@');
    if(!user||user.length>64||user.startsWith('.')||user.endsWith('.')||user.includes('..')||
      !domain?.split('.').every(label=>/^[\p{L}\p{N}][\p{L}\p{N}-]{0,62}$/u.test(label)&&!label.endsWith('-')))return 'email';
  }else if(privateQuestion(value)||value.includes('@'))return 'private';
}
