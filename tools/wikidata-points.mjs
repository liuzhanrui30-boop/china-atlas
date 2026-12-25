import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const endpoint='https://www.wikidata.org/w/api.php';
const agent='TravelPointsCheck/1.0 (one-off coordinate check)';
const langs='en|zh|zh-hans|zh-hant';
const qid=/^Q[1-9]\d*$/;

export function distance([x,y],[a,b]){
  const rad=Math.PI/180;
  const h=Math.sin((b-y)*rad/2)**2+Math.cos(y*rad)*Math.cos(b*rad)*Math.sin((a-x)*rad/2)**2;
  return 12742000*Math.asin(Math.min(1,Math.sqrt(h)));
}

function retryMs(value,time){
  if(!value)return 0;
  return /^\d+$/.test(value)?Number(value)*1000:Math.max(0,(Date.parse(value)||0)-time);
}

// Only one caller can fetch at a time. Persist successful envelopes atomically
// and keep failed replies separately for inspection. A cache hit is not a
// successful network request and cannot reset the consecutive failure count.
export function client({cache,offline=false,request=fetch,wait=delay,now=Date.now}){
  mkdirSync(cache,{recursive:true});
  let next=0,errors=0,active=false;
  return async function query(params){
    if(active)throw Error('Parallel Wikidata requests disabled');
    if(!['wbsearchentities','wbgetentities'].includes(params.action))throw Error('Unexpected Wikidata action');
    const url=endpoint+'?'+new URLSearchParams({...params,format:'json',maxlag:'5'});
    const hash=createHash('sha256').update(url).digest('hex');
    const path=join(cache,hash+'.json.gz');
    if(existsSync(path))return JSON.parse(gunzipSync(readFileSync(path)).toString());
    if(offline)return null;
    active=true;
    try{
      while(errors<5){
        if(now()<next)await wait(next-now());
        next=now()+1000;
        let response,raw;
        try{
          response=await request(url,{headers:{'User-Agent':agent},redirect:'error',signal:AbortSignal.timeout(45000)});
          raw=await response.text();
        }catch(err){
          if(response===undefined)raw=String(err);
        }
        let data;
        try{data=JSON.parse(raw)}catch{ /* log non-JSON replies as received */ }
        if(response?.ok&&data&&!data.error&&
          (params.action==='wbsearchentities'?Array.isArray(data.search):data.entities&&typeof data.entities==='object'&&!Array.isArray(data.entities))){
          writeFileSync(path+'.tmp',gzipSync(raw));
          renameSync(path+'.tmp',path);
          errors=0;
          return data;
        }
        errors++;
        const retry=response?.headers?.get('Retry-After');
        const failure={url,status:response?.status,retry,raw};
        writeFileSync(join(cache,hash+'-'+now()+'-'+errors+'.failed.json.gz'),gzipSync(JSON.stringify(failure)));
        next=Math.max(next,now()+retryMs(retry,now()),now()+Math.min(60000,1000*2**(errors-1)));
      }
      throw Error('Five consecutive Wikidata errors. See the cached replies, then rerun to resume.');
    }finally{active=false}
  };
}

const simplify=s=>(s??'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const label=e=>e?.labels?.en?.value??e?.labels?.zh?.value??'';
const claims=(e,id)=>(e.claims?.[id]??[]).filter(s=>s.rank!=='deprecated').map(s=>s.mainsnak?.datavalue?.value).filter(Boolean);
const ids=(e,id)=>claims(e,id).map(v=>v.id).filter(q=>qid.test(q));
function nameFits(row,e){
  const names=[...Object.values(e.labels??{}),...Object.values(e.aliases??{}).flat()].map(v=>simplify(v.value));
  return row.names.some(s=>!!simplify(s)&&names.includes(simplify(s)));
}

function typeFits(row,types,en){
  const has=(...qs)=>qs.some(q=>types.includes(q));
  if(has('Q5','Q43229','Q4830453','Q783794','Q891723','Q6881511','Q4167410')||
    /person|human$|company|organization|business|enterprise|disambiguation|operator|brand|公司|企业|消歧义/i.test(en))return false;
  const station=has('Q55488','Q928830','Q1339195')||/railway station|railroad station|train station|metro station|铁路车站|鐵路車站|火车站/i.test(en);
  const airport=has('Q1248784','Q62447')||/airport|aerodrome|机场|機場/i.test(en);
  if(row.kind==='airport')return airport;
  if(row.kind==='station')return station&&!airport;
  if(row.kind==='pier')return /ferry|pier|wharf|碼頭|码头/i.test(en)||has('Q30014735');
  if((station||airport||/station|车站|車站/i.test(en))&&!row.names.some(n=>/station|airport|站$|机场/i.test(n)))return false;
  const city=has('Q515','Q42744322','Q748149','Q1549591')||/city|municipality|城市|地级市/i.test(en);
  if(row.kind==='city')return city;
  const district=/district|neighbou?rhood|suburb|town|village|quarter|社区|街道|村镇/i.test(en);
  if(row.kind==='base'&&(city||district))return true;
  if(city&&!district)return false;
  return has('Q33506','Q22698','Q11166728','Q79007','Q34442','Q16560','Q4989906','Q54050','Q8502','Q4022')||
    /museum|temple|monastery|pagoda|cathedral|mosque|church|palace|tomb|cemetery|historic site|heritage site|archaeological site|tourist attraction|landmark|garden|park\b|tower|wall\b|gate\b|square|plaza|bridge|building|theat(re|er)|island|river|canal|harbou?r|beach|lake|mountain|valley|waterfall|cave|scenic area|market|street|road\b|avenue|alley|hutong|promenade|pedestrian zone|寺庙|博物馆|公园|道路|景区|遗址|广场/i.test(en);
}

// Approximate mainland forward shift. Never transform a stored or reported
// coordinate. Either sign can occur when comparing two unlabelled sources.
export function shift([lon,lat]){
  const x=lon-105,y=lat-35,p=Math.PI,s=t=>Math.sin(t*p),r=lat*p/180;
  const u=(20*s(6*x)+20*s(2*x))*2/3;
  const north=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x))+u+
    (20*s(y)+40*s(y/3)+160*s(y/12)+320*s(y/30))*2/3;
  const east=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x))+u+
    (20*s(x)+40*s(x/3)+150*s(x/12)+300*s(x/30))*2/3;
  const k=1-.006693421622965943*Math.sin(r)**2;
  return [lon+east*Math.sqrt(k)*180/(6378245*Math.cos(r)*p),lat+north*k**1.5*180/(6378245*(1-.006693421622965943)*p)];
}

export function match(row,entities,labels={}){
  const candidates=entities.map(e=>{
    const points=claims(e,'P625').filter(p=>(!p.globe||p.globe.endsWith('/Q2'))&&Number.isFinite(p.longitude)&&Number.isFinite(p.latitude)
      &&Math.abs(p.longitude)<=180&&Math.abs(p.latitude)<=90).map(p=>[p.longitude,p.latitude]);
    const point=points[0],m=point?distance(row.stored,point):undefined;
    const types=ids(e,'P31'),admin=ids(e,'P131'),type=types.map(id=>labels[id]??'').join(' ');
    const radius=Math.min(200000,Math.max(row.kind==='airport'?80000:row.kind==='city'?25000:45000,distance(row.stored,row.center)+10000));
    const reason=!nameFits(row,e)?'Name or alias differs':!typeFits(row,types,type)?'Wrong or uncertain type':
      !point?'No Earth coordinate':points.some(p=>distance(p,point)>100)?'Multiple coordinates':
      distance(row.center,point)>radius?'Outside city range':undefined;
    return {id:e.id,label:label(e),types,admin,point,m,reason};
  });
  const viable=candidates.filter(c=>!c.reason).sort((a,b)=>a.m-b.m);
  const c=viable[0]??candidates.find(c=>c.reason!=='Name or alias differs')??candidates[0];
  const additional=candidates.filter(v=>v!==c).map(v=>[v.id,v.label,v.point?.join(', '),v.m===undefined?'':Math.round(v.m)+' m',v.reason??'also fits'].filter(Boolean).join(' '));
  if(!viable.length)return {...c,decision:'unmatched',reason:c?.reason??'No search result',additional};
  let reason;
  if(viable.length>1)reason='Ambiguous name and type';
  else if(row.mainland&&c.m>150&&Math.min(distance(shift(row.stored),c.point),distance(shift(c.point),row.stored))<100)
    reason='Possible GCJ-02 / WGS84 offset';
  else if(c.m>300)reason='More than 300 m apart';
  return {...c,decision:reason?'review':'checked',reason:reason??'Name, type and location agree',additional};
}

export async function check(rows,query,onProgress=()=>{}){
  const entities=new Map(),typeNames={},results=[];
  async function get(ids,labels=false){
    const todo=ids.filter(id=>labels?!Object.hasOwn(typeNames,id):!entities.has(id));
    for(let i=0;i<todo.length;i+=40){
      const slice=todo.slice(i,i+40);
      const answer=await query({action:'wbgetentities',ids:slice.join('|'),languages:langs,
        props:labels?'labels':'claims|labels|aliases'});
      if(!answer)return false;
      for(const id of slice){
        const entity=answer.entities[id];
        if(labels)typeNames[id]=label(entity);
        else entities.set(id,entity);
      }
    }
    return true;
  }
  for(const row of rows){
    const found=new Set(row.seed?[row.seed]:[]);
    let pending=false;
    for(const [i,language] of ['en','zh'].entries()){
      const search=row.names[i]?.trim();
      if(!search)continue;
      const answer=await query({action:'wbsearchentities',language,uselang:language,type:'item',limit:'5',search});
      if(!answer){pending=true;break}
      for(const item of answer.search)if(qid.test(item.id))found.add(item.id);
    }
    if(!pending&&!await get([...found]))pending=true;
    const options=[...found].map(id=>entities.get(id)).filter(e=>e?.id&&e.missing===undefined);
    const types=[...new Set(options.flatMap(e=>ids(e,'P31')))];
    if(!pending&&!await get(types,true))pending=true;
    const result=pending?{decision:'pending',reason:'Awaiting API replies'}:match(row,options,typeNames);
    results.push({...row,...result});
    onProgress(results);
  }
  return results;
}

const clean=s=>String(s??'—').replaceAll('<','&lt;').replaceAll('|','/').replace(/[\r\n]/g,' ');
const line=(...cols)=>'| '+cols.map(clean).join(' | ')+' |';
const point=p=>p?.join(', ');
export function report(rows,previous=''){
  // A new API scan replaces only the automated findings, never human decisions.
  const manual=previous.match(/<!-- point decisions -->[\s\S]*?<!-- end point decisions -->/)?.[0];
  const cities=new Map();
  for(const r of rows){
    const city=r.cityName;
    if(!cities.has(city))cities.set(city,[]);
    cities.get(city).push(r);
  }
  const max=records=>Math.max(-1,...records.filter(r=>r.decision!=='unmatched').map(r=>r.m??-1));
  const count=(records,key)=>records.filter(r=>r.decision===key).length;
  const tally=records=>['checked','review','unmatched','pending'].map(key=>count(records,key));
  const metres=m=>m!=null&&m>=0?Math.round(m):'—';
  const [checked,review,unmatched,pending]=tally(rows);
  const lines=[
    '# Coordinate review','',...(manual?[manual,'']:[]),
    rows.length+' records · '+checked+' checked matches · '+review+' for review · '+unmatched+' unmatched · '+pending+' pending · 0 corrected by this tool.','',
    'Source: [Wikidata](https://www.wikidata.org/wiki/Wikidata:Main_Page), CC0. The source path and field identify each stored point. Values are longitude, latitude. Each Q number identifies the candidate, including rejected candidates. A dash means no value was returned.','',
    'Only a unique name or alias, a plausible instance type (P31), an Earth point (P625) in range and agreement within 300 m can pass. P131 lists administrative parents for inspection. Unmatched rows include rejected candidates. Their distances are excluded from the city ranking.','',
    'For mainland points, compare the displacement with the approximate local WGS84 to GCJ-02 offset in both directions. A difference over 150 m with less than 100 m left after that comparison is flagged. Check nearby pins for a similar direction and size before considering any correction. Neither value is converted or written back.','',
    '## Largest plausible differences by city','',
    '| City | Largest (m) | Checked | Review | Unmatched | Pending |','|---|---:|---:|---:|---:|---:|'];
  for(const [city,group] of [...cities].sort((a,b)=>max(b[1])-max(a[1])||a[0].localeCompare(b[0],'en'))){
    lines.push(line(city,metres(max(group)),...tally(group)));
  }
  lines.push('','## All points','',
    '| City | Point | Record | Stored | Item | Wikidata | Metres | Decision | Reason | P31 / P131 | Other candidates |',
    '|---|---|---|---|---|---|---:|---|---|---|---|');
  for(const r of rows)lines.push(line(r.cityName,r.names.join(' · '),r.source,point(r.stored),
    r.id?'['+r.id+'](https://www.wikidata.org/wiki/'+r.id+') '+r.label:undefined,
    point(r.point),metres(r.m),r.decision,r.reason,r.id?[(r.types??[]).join(', ')||'—',(r.admin??[]).join(', ')||'—'].join(' / '):undefined,
    r.additional?.join(', ')||'—'));
  return lines.join('\n')+'\n';
}
