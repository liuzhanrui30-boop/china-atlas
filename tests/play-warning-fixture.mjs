import {fixtureNow} from './browser-clock.mjs';
import assert from 'node:assert/strict';
import {service} from './service-fixture.mjs';

// Seed the last known store state directly. A fresh Play lookup would mask
// the missed renewal that leaves an active row with an old end date.
export const billingCases=[
  {state:'active',warn:true,access:true},
  {state:'grace',warn:true,access:true},
  {state:'cancelled',warn:true,access:true},
  {state:'active',past:true,warn:true,access:false},
  {state:'grace',past:true,warn:true,access:false},
  {state:'cancelled',past:true,warn:true,access:false},
  {state:'on_hold',warn:true,access:false},
  {state:'paused',warn:true,access:false},
  {state:'pending',warn:true,access:false},
  {state:'awaiting_ack',warn:true,access:false},
  {state:'expired',warn:false,access:false},
  {state:'refunded',warn:false,access:false},
  {state:'replaced',warn:false,access:false},
  {state:'active',store:'other',warn:false,access:true},
  {state:'refunded',second:'paused',warn:true,access:false},
  {state:null,warn:false,access:false}
];

export async function billingFixture(t,kind){
  const api=service(t,kind);
  const create=async()=>{
    const res=await api.sync('create',{device:crypto.randomUUID()});
    assert.equal(res.status,200);
    return res.json();
  };
  const {token,room}=await create(),other=await create();
  const now=fixtureNow(),future=now+86400000;
  const insert=api.db.prepare('INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at) VALUES(?,?,?,?,?,?,?)');
  insert.run('play','another-account','membership',other.room,'active',future,now);
  function select({state,past,store='play',second}){
    api.db.prepare('DELETE FROM atlas_entitlements WHERE home=?').run(room);
    if(state)insert.run(store,'first','membership',room,state,past?now-1000:future,now);
    if(second)insert.run('play','second','membership',room,second,future,now);
  }
  return {api,token,room,select};
}
