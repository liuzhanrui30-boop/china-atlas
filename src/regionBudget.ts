import {amountRange,amountText} from './numberText';
import {rates,visitBand,type Band} from './estimate';
import {localCurrency,regionalDays,regionalGuide,transferMode,type RegionalPreferences} from './regionPlan';

// Local planning allowances. No FX conversion or promise of inventory.
const hk:typeof rates={
  Value:{room:[430,800],meals:[100,190],local:[40,90]},
  Comfort:{room:[850,1600],meals:[200,390],local:[70,180]},
  Premium:{room:[1700,3700],meals:[440,900],local:[190,490]},
};
const mo:typeof rates={
  Value:{room:[380,720],meals:[100,210],local:[30,80]},
  Comfort:{room:[750,1500],meals:[180,380],local:[60,180]},
  Premium:{room:[1600,3700],meals:[400,920],local:[160,430]},
};
const tw:typeof rates={
  Value:{room:[1100,2100],meals:[300,600],local:[120,280]},
  Comfort:{room:[2200,4300],meals:[650,1200],local:[230,540]},
  Premium:{room:[4800,9800],meals:[1300,3000],local:[570,1250]},
};
const times=([a,b]:Band,n:number):Band=>[Math.round(a*n),Math.round(b*n)];
const add=([a,b]:Band,[c,d]:Band):Band=>[a+c,b+d];
export function money(currency:string,range:Band,zh=false,keepCode=false){
  const amount=amountRange(range,zh);
  return keepCode?currency+' '+amount:amountText(currency,amount);
}
export function regionEstimate(p:RegionalPreferences,days=regionalDays(p)){
  const currency=localCurrency(p.id);
  const {stops}=regionalGuide(p.id);
  const tier=({HKD:hk,MOP:mo,TWD:tw,CNY:rates})[currency][p.budget];
  const rooms=Math.ceil(p.people/2);
  const costly=['bj','sh','gd'].includes(p.id);
  const nightly=times(tier.room,costly?1.25:1);
  const sleep=times(nightly,(days.length-1)*rooms);
  const food=times(tier.meals,p.people*days.length*(costly?1.2:1));
  const local=times(tier.local,p.people*days.length*(costly?1.2:1));
  let changes:Band=[0,0],outings:Band=[0,0],admission:Band=[0,0];
  // One reserved transfer day per change, except the Li River cruise which
  // already includes the trip downstream. A quoted tour may bundle these items.
  for(const d of days) {
    if(d.kind==='transfer'){
      const mode=transferMode(p.id,d.base,d.end);
      const allowance:Band=p.id==='tw'?[320,1500]:mode==='flight'?[480,1700]:
        mode==='road'?[55,360]:mode==='connection'?[95,440]:[55,340];
      changes=add(changes,times(allowance,p.people));
    }
    for(const index of d.picks){
      const s=stops[index]!;
      if(currency==='CNY'){
        if(s.mode==='r')outings=add(outings,times([280,900],Math.ceil(p.people/3)));
        if(s.mode==='k')outings=add(outings,times([100,320],p.people));
        if(s.mode==='s')outings=add(outings,times([30,145],p.people));
        if(s.mode==='b')outings=add(outings,times([40,145],p.people));
        const known=s.partner?visitBand(s.partner):undefined;
        const entry:Band=known??(s.type==='w'?[0,60]:s.type==='b'?[130,530]:s.type==='m'?[90,370]:[0,200]);
        admission=add(admission,times(entry,p.people));
      }else{
        const entry:Band=p.id==='tw'?(s.type==='m'?[200,650]:[0,400]):[0,130];
        admission=add(admission,times(entry,p.people));
        if(p.id==='tw'&&s.type==='m')outings=add(outings,times([450,980],p.people));
      }
    }
  }
  const rides=add(local,outings);
  const breakdown=[
    {name:'Accommodation',band:sleep},{name:'Food',band:food},{name:'Local rides & day trips',band:rides},
    {name:'Between bases',band:changes},{name:'Sights & activities',band:admission},
  ].filter(x=>x.band[1]>0);
  const total=breakdown.reduce<Band>((sum,x)=>add(sum,x.band),[0,0]);
  return {currency,nightly,rooms,breakdown,total,perPerson:times(total,1/p.people),requiresQuote:p.id==='xz'};
}
