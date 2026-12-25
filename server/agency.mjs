import {agencyFields,agencyIdentity,fieldIssue} from '../src/agency.ts';
import {cities,places} from '../src/catalog.ts';
import {regionalGuide,regionalIds} from '../src/regionPlan.ts';
import {nextDate} from '../src/dateText.ts';
import words from '../src/zh.json' with {type:'json'};
import {digest,fail,quota,statement} from './access.mjs';
import {agencyLifetime} from './support-retention.mjs';

export function configuredAgency(env){
  if(env.ATLAS_AGENCY_ENABLED==='1')
    return agencyIdentity(env.ATLAS_AGENCY_LEGAL_NAME,env.ATLAS_AGENCY_LICENCE);
}

const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));

// Only public destination and sight labels are valid, even for hand-built POSTs.
let catalogue;
function labels(){
  if(catalogue)return catalogue;
  const destinations=new Set(),sights=new Set();
  for(const c of Object.values(cities))destinations.add(c.name).add(c.chinese);
  for(const p of places)sights.add(p.name).add(words[p.name]??p.name);
  for(const id of regionalIds){
    const {data,stops}=regionalGuide(id);
    for(const b of data.bases)destinations.add(b.en).add(b.zh);
    for(const s of stops)sights.add(s.name).add(s.chinese);
  }
  return catalogue={destinations,sights};
}

function itinerary(days){
  if(!Array.isArray(days)||!days.length||days.length>30)fail(400);
  const {destinations,sights}=labels();
  return days.map((day,i)=>{
    if(!exact(day,['date','destination','stops']))fail(400);
    const {date,destination,stops}=day;
    if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
      nextDate(days[0].date,i)!==date||!destinations.has(destination)||!Array.isArray(stops)||
      stops.length>20||!stops.every(s=>sights.has(s)))fail(400);
    return {date,destination,stops};
  });
}

function checked(data,agency){
  const {request,requestId,consent}=data;
  if(!exact(data,['action','category','requestId','request','consent'])||consent!==true||
    typeof requestId!=='string'||!/^[a-f0-9]{32}$/.test(requestId)||
    !exact(request,['agency',...agencyFields,...(request?.trip===undefined?[]:['trip'])])||
    !exact(request.agency,['legalName','licence']))fail(400);
  // Never deliver to a replacement agency under an earlier disclosure.
  if(agency.legalName!==request.agency.legalName||agency.licence!==request.agency.licence)fail(409);
  const result={agency};
  for(const key of agencyFields){
    if(fieldIssue(key,request[key]))fail(400);
    result[key]=request[key].trim();
  }
  if(request.trip!==undefined)result.trip=itinerary(request.trip);
  return result;
}

export async function requestPlanning(db,data,client,env){
  const agency=configuredAgency(env);
  if(!agency)fail(404);
  const request=checked(data,agency);
  const retry=await digest('agency-retry:'+data.requestId);
  const message=JSON.stringify({retry,request});
  // The random server ID and the traveller's opaque operation ID are both
  // needed to reproduce a receipt. Neither ID alone grants read/delete access.
  const receiptFor=id=>digest('agency-receipt:'+id+':'+data.requestId);
  async function confirmed(){
    // Require the unique index before accepting writes on an upgraded host.
    const row=await statement(db,`SELECT id,message,receipt_hash,created FROM atlas_feedback INDEXED BY atlas_agency_retry
      WHERE category='agency' AND json_extract(message,'$.retry')=?`,retry).first();
    if(!row)return;
    if(row.message!==message||row.created<=Date.now()-agencyLifetime)fail(409);
    const receipt=await receiptFor(row.id);
    if(await digest(receipt)!==row.receipt_hash)fail(503);
    return {receipt,expires:row.created+agencyLifetime};
  }
  const prior=await confirmed();
  if(prior)return prior;
  if(await quota(db,'feedback:'+client,3600000,6)&&await quota(db,'inbox',60000,30)){
    const id=crypto.randomUUID(),hash=await digest(await receiptFor(id));
    // A snapshot trigger can contribute to D1 changes even on a conflict.
    // Confirm the actual winner, including its content, before acknowledging.
    await statement(db,`INSERT INTO atlas_feedback(id,receipt_hash,category,message,created)
      VALUES(?,?,'agency',?,?) ON CONFLICT DO NOTHING`,id,hash,message,Date.now()).run();
    return await confirmed()??fail(503);
  }
  return await confirmed()??fail(429);
}

function cell(value){
  const text=String(value).replace(/[\r\n\t]/g,' ');
  const prefix=/^[\s\p{Cf}]*[=+@-]/u.test(text.normalize('NFKC'))?"'":'';
  return '"'+prefix+text.replaceAll('"','""')+'"';
}

// Export one selected request. Never bundle different recipients or unrelated tickets.
export function agencyCSV(row){
  const {agency,dates,group,priorities,budget,email,trip}=JSON.parse(row.message).request;
  const header=['Request / 请求编号','Received UTC / 收到时间','Answered UTC / 回复时间','Agency / 旅行社',
    'Licence / 许可证号','Dates / 日期','Group / 出行人数','Priorities / 旅行需求','Budget range / 预算范围',
    'Contact email / 联系邮箱','Trip / 行程'];
  const values=[row.id,new Date(row.created).toISOString(),row.answered?new Date(row.answered).toISOString():'',
    agency.legalName,agency.licence,dates,group,priorities,budget,email,
    trip?.map(d=>[d.date,d.destination,...d.stops].join(' · ')).join(' | ')??''];
  return [header,values].map(line=>line.map(cell).join(',')+'\r\n').join('');
}
