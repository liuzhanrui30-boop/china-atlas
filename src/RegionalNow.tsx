import {View} from 'react-native';
import {DayCompass,type DayActions,type DayTarget} from './DayCompass';
import {useLanguage,useTranslate} from './language';
import {images} from './regionMedia';
import {regionalDays,regionalGuide,regionalStays,baseName,dayLabel,visitName,visitIssues,modeText,timeHint,transferMode} from './regionPlan';
import {addressKey,type RegionRecord} from './regionStore';
import type {BookingContext} from './bookings';
import {Button,common} from './ui';

export type LiveRegion={
  record:RegionRecord;index:number;
  openDay:(date?:string)=>void;mark:(items:string[])=>void;
};

export function RegionalNow({live,selected,onSelect,context,...actions}:DayActions&{
  live:LiveRegion;selected?:number;onSelect:(n:number)=>void;context:BookingContext;
}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const {record,openDay,mark}=live;
  const {plan,visits=[]}=record;
  const days=regionalDays(plan),guide=regionalGuide(plan.id);
  const index=Math.min(selected??live.index,days.length-1);
  const day=days[index]!,date=day.date;
  const name=baseName(guide.data.bases[day.base]!,lang);
  const stays=regionalStays(days);
  const tonight=stays.find(s=>s.checkIn<=date&&date<s.checkOut);
  const hotel=tonight&&record.addresses?.[addressKey(tonight)];
  const here=stays.find(s=>s.checkIn<date&&date<=s.checkOut);
  const origin=here&&record.addresses?.[addressKey(here)];
  const id=(i:number)=>date+'/'+i;
  const remaining=day.picks.filter(i=>!visits.includes(id(i)));
  const last=visits.filter(v=>day.picks.some(i=>v===id(i))).at(-1);
  const done=day.kind==='visit'&&!remaining.length;
  const show=()=>openDay(date);
  const current=live.index===index;
  function targetFor(active?:number):DayTarget{
    if(active!==undefined){
      const spot=guide.stops[active]!,slot=day.picks.indexOf(active);
      const window=timeHint(spot,slot);
      const issue=visitIssues(plan,days).some(v=>v.date===date&&v.index===active);
      return {
        untilMinute:window==='Late afternoon'?20*60:window==='Morning'?(day.picks.length>1?13:17)*60:18*60,
        title:visitName(spot,lang),label:t(window)+' · '+t(modeText[spot.mode]!),
        icon:'pin',address:issue?undefined:spot.pin,image:images[spot.key]?.source,
        from:slot?guide.stops[day.picks[slot-1]!]!.pin:undefined,
        open:show,alert:issue,
        visit:current?()=>mark([...visits,id(active)]):undefined,
        hint:issue?(zh?'可能闭馆或有季节限制。请先查看当天详情。':'Possible closure or seasonal restriction. Check day details first.'):undefined,
      };
    }
    if(hotel&&(done||day.kind==='arrive'||day.kind==='free')){
      return {title:zh?'今晚的酒店':'Tonight’s hotel',icon:'bed',open:show,address:hotel,
        label:done?t('All planned stops visited'):dayLabel(guide,day,lang)};
    }
    const transfer=day.kind==='transfer';
    const hint=transfer?(zh?'核对车票上的出发站，留出取行李和换乘时间。':'Check the station or terminal on your ticket. Allow time to collect your bags.'):
      day.kind==='arrive'?(zh?'查看抵达交通、酒店区域和首晚建议。':'See arrival options, where to stay and what to do first.'):
      day.kind==='leave'?(zh?'确认返程车站或航站楼，给退房和换乘留出时间。':'Check your departure terminal and allow time for checkout and connections.'):undefined;
    return {title:done?t('All planned stops visited'):dayLabel(guide,day,lang),icon:done?'done':transfer?'train':day.kind==='free'?'explore':'plane',
      label:transfer?t(modeText[transferMode(plan.id,day.base,day.end)]!):zh?'当日安排':'Day plan',
      open:show,hint};
  }
  return <View style={{gap:7}}>
    <DayCompass key={date} {...{...actions,context,index,onSelect}} day={date} title={name}
      count={days.length} targets={remaining.length?remaining.map(targetFor):[targetFor()]} hotel={origin} tonight={hotel}/>
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <Button mode="soft" icon="calendar" onPress={show}>{current?(zh?'打开今日安排':'Open today’s plan'):(zh?'当日详情':'Day details')}</Button>
      <Button mode="plain" icon="trip" onPress={()=>openDay()}>Open trip</Button>
    </View>
    {last&&current&&<Button mode="plain" icon="reset" onPress={()=>mark(visits.filter(v=>v!==last))}>Undo last visit</Button>}
  </View>;
}
