import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds,places} from '../src/catalog';
import {mealDetails} from '../src/dayDetails';
import {choices,localMenu,mealLog} from '../src/dayMeals';
import {dayTimeline} from '../src/dayTimeline';
import {loadSightGuides} from '../src/sightGuides';
import type {FoodNeed} from '../src/travelPreferences';
import {build,dayCases} from './dayCases';
import {writeDinnerReview} from './dinnerReview';

test('61 itineraries lead with local food, reserve the first full dinner and keep a three-day gap',async()=>{
  const trips=dayCases(),records=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  assert.equal(trips.length,61);
  const covered=new Set<string>();
  for(const trip of trips){
    const last=new Map<string,number>();
    let city='',full=false;
    let dinners:boolean[]=[];
    const check=()=>assert.ok(dinners.slice(0,4).filter(Boolean).length>=Math.min(3,dinners.length),city);
    for(const [index,d] of trip.days.entries()){
      if(d.city!==city){check();dinners=[];full=false;city=d.city}
      const v=dayTimeline({trip,catalog:places},index,'en',records);
      const dinner=v.items.find(r=>r.kind==='dinner');
      if(dinner)dinners.push(!!dinner.dishes?.[0]&&!dinner.dishes[0].common);
      if(!full&&v.day.kind==='full'){
        assert.equal(dinner?.dishes?.[0]?.chinese,localMenu(d.city)[0]!.chinese,city+' '+d.date);
        full=true;
      }
      if(v.visited.some(s=>s.id==='muslim-quarter')){
        assert.equal(dinner?.context,'Muslim Quarter');
        assert.equal(dayTimeline({trip,catalog:places},index,'zh',records).items.find(r=>r.kind==='dinner')?.context,'回民街');
        assert.ok(dinner?.dishes?.[0]?.halalStyle);
        assert.ok(!dinner?.dishes?.some(c=>c.usual?.includes('pork')));
      }
      for(const r of v.items){
        const origin=(r.kind==='journey'||r.kind==='breakfast')&&d.rail?d.rail.from:d.city;
        if(r.kind==='lunch'||r.kind==='dinner'||r.kind==='journey'&&r.waiter){
          const first=r.dishes?.[0];
          assert.ok(first&&!first.common&&first.kind==='main',origin+' '+d.date+' '+r.kind);
          if(r.kind!=='journey')assert.ok(localMenu(origin).includes(first));
          covered.add(origin);
        }
        for(const dish of r.dishes??[]){
          const key=origin+'/'+dish.chinese;
          assert.ok((last.get(key)??-4)<=index-4,key+' '+d.date);
          last.set(key,index);
          if(!dish.common)assert.ok(dish.note&&dish.usual,key+' has an ordering note and ingredient marks');
          if(dish.note)assert.ok(r.details.some(l=>l.value.includes(dish.note![0]!)),key);
        }
      }
    }
    check();
  }
  assert.deepEqual(covered,new Set(cityIds));
  const stats=writeDinnerReview(trips,records);
  assert.equal(stats.localDinners,stats.dinners);
  assert.equal(stats.localLunches,stats.lunches);
  assert.equal(stats.localPacked,stats.packed);
});

test('the last Shanghai lunch offers an alternative to shrimp',()=>{
  const trip=dayCases()[21]!;
  const lunch=dayTimeline({trip,catalog:places},trip.days.length-1).items.find(r=>r.kind==='lunch')!;
  assert.equal(lunch.dishes?.length,2);
  assert.ok(lunch.dishes!.some(d=>!d.usual?.includes('seafood')));
});

test('dietary filters apply before ranking, including sides, packed food and snack breaks',()=>{
  const profiles:FoodNeed[][]=[['vegetarian'],['halal'],['noSpice'],['vegetarian','noSpice'],['halal','vegetarian'],['allergies']];
  for(const city of cityIds)for(const needs of profiles){
    for(const course of ['breakfast','lunch','dinner','break'] as const){
      for(const packed of course==='lunch'?[true,false]:[false]){
        const options=choices(city,course,needs,mealLog(),packed);
        if(needs.includes('allergies'))assert.deepEqual(options,[]);
        for(const dish of options){
          const {usual=[]}=dish;
          if(needs.includes('halal'))assert.ok(dish.halalStyle&&!usual.includes('pork'));
          if(needs.includes('vegetarian'))assert.ok((dish.common||dish.vegetarian)&&
            !usual.some(m=>['pork','beef','seafood'].includes(m)));
          if(needs.includes('noSpice'))assert.ok(!dish.chilli&&!usual.includes('verySpicy'));
        }
      }
    }
  }
  const trip=build([['chengdu','chongqing'],7]);
  const {day}=dayTimeline({trip,catalog:places},1);
  for(const lang of ['en','zh'] as const){
    const dinner=mealDetails(day,'dinner',day.area,lang);
    assert.equal(dinner.dishes[0]?.chinese,'四川火锅');
    assert.match(dinner.details.map(l=>l.value).join(' '),lang==='zh'?/通常含牛肉.*通常很辣/:/Usually contains beef.*Usually very spicy/);
    const allergy=mealDetails({...day,answers:{foodNeeds:['allergies','halal']}},'dinner',day.area,lang);
    assert.deepEqual(allergy.dishes,[]);
    assert.match(allergy.waiter,/过敏/);assert.match(allergy.waiter,/清真/);assert.match(allergy.waiter,/交叉接触/);
  }
});

test('fourteen days in any city keep local mains in reserve for each lunch and dinner',()=>{
  for(const city of cityIds){
    const log=mealLog();
    log.signatureDay=1;log.end=13;
    const last=new Map<string,number>();
    for(let i=0;i<=log.end;i++){
      log.index=i;
      log.yesterday=log.today;log.today=new Set();
      for(const course of ['breakfast','lunch','dinner'] as const){
        if(i===0&&course!=='dinner'||i===log.end&&course==='dinner')continue;
        const selected=choices(city,course,[],log);
        const label=city+' day '+(i+1)+' '+course;
        if(course!=='breakfast')assert.ok(selected[0]&&!selected[0].common&&selected[0].kind==='main',label);
        for(const dish of selected){
          assert.ok((last.get(dish.chinese)??-4)<=i-4,label+' '+dish.chinese);
          last.set(dish.chinese,i);
        }
      }
    }
  }
});
