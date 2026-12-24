import {day,fail,statement} from './access.mjs';

// Travel dates use the same civil day as China Atlas itineraries. A blank
// selection is an instant from Play, never the time of a later restore.
const date=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
const invalid=()=>fail(400,'invalid_start');
export function windowFor(now,days){
  return {today:date(now),latestDate:date(now+days*day)};
}
export function startTime(value,now,latest){
  if(value===undefined)return now;
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))invalid();
  const time=Date.parse(value+'T00:00:00+08:00');
  if(!Number.isFinite(time)||date(time)!==value||value<date(now)||time>latest)invalid();
  return Math.max(time,now);
}

export function timePass(receipt,settings,prior,choice) {
  const {completed,product}=receipt;
  const pass=prior??{duration_ms:settings.passes[product]*day,starts_at:0,latest_start:0,settlement:'pending'};
  if(pass.settlement==='refunded'||receipt.state==='refunded'||receipt.state==='cancelled'&&pass.settlement==='owned'){
    pass.settlement='refunded';
    receipt.state='refunded';
  }else if(pass.settlement==='cancelled'||receipt.state==='cancelled'){
    pass.settlement='cancelled';
    receipt.state='cancelled';
  }else if(pass.settlement==='consumed'||receipt.consumed){
    pass.settlement='consumed';
    receipt.state='expired';
  }else if(receipt.state==='pending'){
    if(!prior&&choice!==undefined){
      const now=Date.now();
      pass.starts_at=startTime(choice,now,now+settings.maxStartDays*day);
    }
  }else{
    if(!pass.latest_start){
      pass.latest_start=completed+settings.maxStartDays*day;
      // A pending payment may clear after the originally chosen day.
      pass.starts_at=prior?Math.max(completed,pass.starts_at):startTime(choice,completed,pass.latest_start);
    }
    pass.settlement='owned';
    receipt.until=pass.starts_at+pass.duration_ms;
    if(!Number.isFinite(new Date(receipt.until).getTime()))fail(503,'membership_unavailable');
  }
  receipt.pass=pass;
}

// A write follows the matching entitlement in the same transaction. A lost
// lease or a concurrent deletion must not move the surviving dates.
export function savePass(sql,id,home,pass,requestId,now){
  return sql(`INSERT INTO atlas_play_passes(purchase_id,starts_at,duration_ms,latest_start,settlement)
    SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM atlas_entitlements e JOIN atlas_store_checks c
      ON c.store=e.store AND c.purchase_id=e.purchase_id
      WHERE e.store='play' AND e.purchase_id=? AND e.home=? AND e.verified_at=?
        AND c.request_id=? AND c.expires>?)
    ON CONFLICT(purchase_id) DO UPDATE SET starts_at=excluded.starts_at,
      latest_start=excluded.latest_start,settlement=excluded.settlement`,
    id,pass.starts_at,pass.duration_ms,pass.latest_start,pass.settlement,id,home,now,requestId,now);
}

export async function passStatus(db,home,now){
  const {results}=await statement(db,`SELECT e.product_id AS product,e.state,p.starts_at AS startsAt,
      e.member_until AS endsAt,p.latest_start AS latest
    FROM atlas_entitlements e JOIN atlas_play_passes p ON p.purchase_id=e.purchase_id
    WHERE e.home=? AND e.store='play' AND p.settlement IN ('pending','owned')
      AND e.state IN ('active','pending','awaiting_ack','consuming')
    ORDER BY p.starts_at`,home).all();
  if(!results.length)return {};
  const changes=results.flatMap(p=>p.state==='active'?[p.startsAt,p.endsAt]:[]).filter(ms=>ms>now);
  const passes=results.map(({product,state,startsAt,endsAt,latest})=>{
    if(state==='pending'||state==='awaiting_ack')return {product,state:'pending'};
    return {product,startsAt,endsAt,today:date(now),latestDate:date(latest),
      state:now>=endsAt?'ended':now<startsAt?'scheduled':'active'};
  });
  const current=passes.filter(p=>p.state!=='ended');
  // A new paid item can follow a lost consume response for the same SKU.
  return {passes:current.length?current:passes,...changes.length?{nextPassChange:Math.min(...changes)-now}:{}};
}

// The current start is an optimistic lock. An old form cannot rewind a newer
// edit. Only a signed-in owner can change a still-future, acknowledged pass.
export async function changeStart(db,home,data,lease){
  const {product,startsAt,startDate}=data;
  if(typeof product!=='string'||!Number.isSafeInteger(startsAt)||!startDate)invalid();
  const sql=(q,...args)=>statement(db,q,...args);
  const pass=await sql(`SELECT p.* FROM atlas_play_passes p JOIN atlas_entitlements e
    ON e.purchase_id=p.purchase_id AND e.store='play' WHERE e.home=? AND e.product_id=?
    AND e.state='active' AND p.starts_at=? AND p.settlement='owned'`,home,product,startsAt).first();
  if(!pass)invalid();
  const id=pass.purchase_id,requestId=crypto.randomUUID();
  await lease(db,id,requestId);
  try{
    const now=Date.now(),next=startTime(startDate,now,pass.latest_start);
    if(startsAt<=now)invalid();
    const [updated]=await db.batch([
      sql(`UPDATE atlas_play_passes SET starts_at=? WHERE purchase_id=? AND starts_at=? AND settlement='owned'
        AND EXISTS(SELECT 1 FROM atlas_entitlements e JOIN atlas_store_checks c
          ON c.store=e.store AND c.purchase_id=e.purchase_id WHERE e.home=? AND e.store='play'
          AND e.purchase_id=? AND e.state='active' AND c.request_id=? AND c.expires>?)`,
        next,id,startsAt,home,id,requestId,now),
      sql(`UPDATE atlas_entitlements SET member_until=? WHERE home=? AND store='play' AND purchase_id=?
        AND state='active' AND EXISTS(SELECT 1 FROM atlas_play_passes WHERE purchase_id=? AND starts_at=?)`,
        next+pass.duration_ms,home,id,id,next)
    ]);
    if(!updated.meta.changes)invalid();
  }finally{
    await sql("DELETE FROM atlas_store_checks WHERE store='play' AND purchase_id=? AND request_id=?",id,requestId).run();
  }
}
