import type {Place} from './catalog';
import {config} from './hosting';
import {guideLink} from './guideLinks';
import {isRegionId} from './regionPlan';
import {readRegionFragment,regionFragment} from './regionStore';
import {readSharedTrip,tripCode} from './transfer';

export function readRegionalCode(code:unknown) {
  if(typeof code!=='string'||code.length>96)return;
  const id=/^#journey=1\.([a-z]{2})\./.exec(code)?.[1];
  if(isRegionId(id))return readRegionFragment(code,id);
}

// Both backends accept only a canonical share payload. In particular, never
// persist a pasted URL, local progress flags, login material or extra fields.
export function canonicalTeamCode(value:unknown,places:Place[]){
  if(typeof value!=='string'||value.length>9000)return;
  const region=readRegionalCode(value);
  if(region)return regionFragment(region);
  const classic=readSharedTrip(value,places);
  if(classic)return tripCode(classic,true);
}

// Paste is local only. A URL can only contribute a recognized plan fragment.
export function pastedCode(input:string) {
  const s=input.trim();
  if(s.startsWith('#'))return s;
  if(s.length>9200)return '';
  try{
    const url=new URL(s);
    if(url.username||url.password||url.search)return '';
    const journey=readRegionalCode(url.hash);
    const guide=guideLink(url);
    if(guide && (guide.route.name!=='journey'||journey))return guide.hash;
    const path=journey?'/journey/'+journey.id:'/trips';
    const page=url.origin+url.pathname.replace(/\/$/,'');
    if(page===config.web+path||page===config.oldWeb+path)return url.hash;
  }catch{}
  return '';
}
