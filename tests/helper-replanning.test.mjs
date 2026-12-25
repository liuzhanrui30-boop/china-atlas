import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityIds,places} from '../src/catalog.ts';
import {interests,openOn} from '../src/planner.ts';
import {isNightSight} from '../src/signatures.ts';
import {hasInterest} from '../server/second-interests.mjs';
import {byId} from '../server/knowledge.mjs';
import {daysOf,timelines} from '../server/trip-view.mjs';
import {walkingKm} from '../server/walking.mjs';
import {assistant,city} from './helper-fixture.mjs';

test('a mobility flag alone does not reduce the walking comparison',()=>{
  const view=factor=>({items:[{kind:'visit',stop:{},visitMinutes:90,walk:90*factor},{kind:'move',walk:.4}]});
  assert.equal(walkingKm(view(.005)),walkingKm(view(.012)));
  assert.equal(walkingKm(view(.005)),90*.012+.4);
});

for(const kind of ['local','worker']){
  test(kind+' five-day replans replace only with a matching sight and explain gaps',async t=>{
    const failures=[];
    let ask;
    for(const id of cityIds){
      if(cityIds.indexOf(id)%10===0)({ask}=await assistant(t,kind));
      const trip=city(id),dates=daysOf(trip).map(d=>d.date),saved=trip.days.flatMap(d=>d.stops);
      const requests=new Set();
      for(const interest of interests){
        const available=places.filter(p=>!p.outing&&p.city===id&&hasInterest(p,interest)&&dates.some(d=>openOn(p,d)));
        const {result}=await ask({q:'Replan my trip for '+interest+'.',trip,calls:[['replan_trip',{interests:[interest]}]],reply:'Review the new stops.'});
        const plan=result.proposal?.trip;
        if(!plan){failures.push([id,interest,result.content]);continue}
        const route=plan.days.map(d=>d.stops),stops=route.flat().filter(k=>!isNightSight(k)&&!trip.mustSee.includes(k));
        const matches=stops.filter(k=>hasInterest(byId.get(k),interest));
        assert.deepEqual(plan.needs.interests,[interest]);
        requests.add(interest);
        // A short catalogue can already be exhausted. Every missing stop
        // needs its own new match on that date, even in a mixed pair.
        const wanted=k=>hasInterest(byId.get(k),interest);
        const all=route.flat();
        assert.deepEqual(all.filter(k=>byId.get(k)?.outing&&!saved.includes(k)),[],id+' unexpected stand-alone trip');
        assert.deepEqual(all.filter(k=>!saved.includes(k)&&!wanted(k)),[],id+' '+interest+' unrelated addition');
        for(const [i,day] of trip.days.entries()){
          const gone=day.stops.filter(k=>!all.includes(k));
          const newMatches=route[i].filter(k=>!saved.includes(k)&&wanted(k));
          assert.deepEqual(gone.filter(wanted),[],id+' '+interest);
          assert.ok(gone.length<=newMatches.length,id+' '+interest+' day '+(i+1));
        }
        if(available.length>=3){
          // Preserve a majority where the saved trip already had it.
          // On other trips no replacement may reduce the matching share.
          const old=saved.filter(k=>!isNightSight(k)&&!trip.mustSee.includes(k));
          if(!matches.length||matches.length*old.length<old.filter(wanted).length*stops.length)
            failures.push([id,interest,route]);
        }
        if(available.length){
          // An interest cannot displace the only visit on a full day.
          for(const [i,d] of daysOf(trip).entries()){
            if(d.kind!=='explore'||!d.stops.length)continue;
            assert.ok(route[i].some(k=>!isNightSight(k)),id+' '+interest+' day '+(i+1));
          }
          assert.ok(route.flat().filter(wanted).length>=saved.filter(wanted).length,id+' '+interest);
        }
        if(available.length<3&&!/only|no |few|limited/i.test(result.content))failures.push([id,interest,'missing caveat']);
        const views=(await timelines(plan,4))('en');
        assert.deepEqual(views.flatMap(v=>v.conflicts),[],id+' '+interest);
        for(const [i,d] of daysOf(plan).entries())for(const k of d.stops){
          assert.ok(openOn(byId.get(k),d.date));
          assert.ok(views[i].items.some(r=>r.stop?.id===k),id+' '+k);
        }
      }
      assert.deepEqual([...requests],interests,id);
    }
    assert.deepEqual(failures,[]);
  });

  test(kind+' relaxed schedules cap actual visits, including automatic stops, across the catalogue',async t=>{
    const {ask}=await assistant(t,kind);
    for(const id of cityIds){
      const {result}=await ask({q:'Make it more relaxed.',trip:city(id),
        calls:[['change_pace',{pace:'Relaxed'}]],reply:'Review the shorter days.'});
      assert.ok(result.proposal,id+' '+result.content);
      for(const view of (await timelines(result.proposal.trip,4))('en')){
        const minutes=view.items.reduce((n,r)=>n+(r.visitMinutes??(r.kind==='visit'?r.end-r.start:0)),0);
        assert.ok(minutes<=300,id+' '+view.day.date+' '+minutes);
        assert.deepEqual(view.conflicts,[]);
      }
    }
  });

  test(kind+' light local walks fit between arrival, luggage and departure',async t=>{
    const {ask}=await assistant(t,kind);
    for(const id of ['zhangjiajie','lijiang']){
      // A short version of the departure sight now takes precedence.
      // Exercise the local outing separately when that morning is free.
      const trip=city(id),last=trip.days.at(-1);
      const retained=await ask({q:'Replan with less walking.',trip,
        calls:[['replan_trip',{lessWalking:true}]],reply:'Leave time to rest.'});
      assert.deepEqual(retained.result.proposal.trip.days.at(-1).stops,last.stops);
      const morning=(await timelines(retained.result.proposal.trip,4))('en')[4];
      assert.ok(morning.items.some(r=>r.stop?.id===last.stops[0]&&r.end<=morning.items.find(r=>r.id==='pickup').start));
      last.stops=[];
      const {result}=await ask({q:'Replan with less walking.',trip,
        calls:[['replan_trip',{lessWalking:true}]],reply:'Leave time to rest.'});
      const views=(await timelines(result.proposal.trip,4))('en');
      for(const i of [0,4])assert.ok(views[i].items.some(r=>r.kind==='visit'&&r.stop),id+' '+i);
      const walk=views[4].items.find(r=>r.kind==='visit'&&r.outing);
      assert.ok(walk&&walk.end<=views[4].items.find(r=>r.id==='pickup').start);
      assert.ok(result.proposal.changes.some(s=>s.includes(walk.stop.name)));
      assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
    }
  });

  test(kind+' less walking uses shorter accessible visits and comparable distances',async t=>{
    const {ask}=await assistant(t,kind);
    for(const interests of [[],['Nature']]){
      const trip=city(),{result}=await ask({q:'Replan my Beijing trip with less walking.',trip,
        calls:[['replan_trip',{lessWalking:true,interests}]],reply:'Try shorter visits.'});
      const plan=result.proposal.trip;
      assert.ok(plan.days[0].stops.length&&plan.days.at(-1).stops.length);
      for(const id of ['palace','summer-palace','temple-heaven','great-wall']){
        assert.ok(plan.days.flatMap(d=>d.stops).includes(id),id);
      }
      assert.match(result.content,/central axis.*cable car.*steps/i);
      const views=(await timelines(plan,4))('en');
      const visits=views.flatMap(v=>v.items.filter(r=>r.kind==='visit'&&r.stop?.place));
      assert.ok(visits.length>=4);
      assert.ok(visits.every(r=>r.visitMinutes<=90));
      assert.match(result.content,/short|flat|level|stairs|shore/i);
      assert.match(result.proposal.changes.join(' '),/Walking.*km.*→.*km/);
      assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
    }
  });

  test(kind+' family days keep both palace parks and daylight routes finish before dinner',async t=>{
    const {ask}=await assistant(t,kind);
    for(const [id,args] of [
      ['beijing',{children:1}],['harbin',{lessWalking:true}],['harbin',{children:1}],
      ['harbin',{interests:['History']}],['changsha',{interests:['History']}],
      ['xiamen',{lessWalking:true}],['pingyao',{interests:['Food']}],
      ...['zhangjiajie','hohhot','shenyang'].map(id=>[id,{lessWalking:true,interests:['Nature']}])
    ]){
      const trip=city(id),{result}=await ask({q:'Replan this trip.',trip,calls:[['replan_trip',args]],reply:'Check the route.'});
      const next=result.proposal?.trip;
      assert.ok(next,id+' '+result.content);
      if(!args.interests)assert.deepEqual(next.days.map(d=>d.stops),trip.days.map(d=>d.stops));
      if(id==='beijing')assert.ok(next.times['2032-04-13']['visit:summer-palace'].minutes<=90);
      for(const v of (await timelines(next,4))('en')){
        assert.deepEqual(v.conflicts,[]);
        for(const r of v.items)if(/daylight|daytime|sunset/i.test(r.stop?.place?.hours??'')&&!r.stop.open)
          assert.ok(r.end<=1050,id+' '+r.id+' '+r.end);
      }
    }
  });
}
