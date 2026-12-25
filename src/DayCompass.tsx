import {durationText} from './durationText';
import {useEffect,useState} from 'react';
import {AppState,Pressable,View} from 'react-native';
import {StopArt} from './StopArt';
import type {Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import {chinaClock,dayFocus,plannedTarget,relativeTime} from './today';
import {bookingLabel,type BookingContext} from './bookings';
import {bookingStyle} from './BookingArt';
import {formatDate} from './planner';
import {TodayScene} from './TodayScene';
import {Navigate} from './Navigate';
import {Button,common,depth,Icon,palette,radius,Sheet,T,type IconName} from './ui';

export type DayTarget={
  title:string;label:string;icon:IconName;address?:string;from?:string;stop?:Place|string;
  hint?:string;alert?:boolean;minutes?:number;untilMinute?:number;open?:()=>void;visit?:()=>void;
};
export type DayActions={
  onCopy:(s:string)=>void;openUrl:(url:string)=>void;onShow:(title:string,address:string)=>void;
  onReservations:(date?:string)=>void;
};
type Props=DayActions&{
  day:string;index:number;title:string;count:number;onSelect:(index:number)=>void;
  context?:BookingContext;targets:DayTarget[];hotel?:string;tonight?:string;
};

export function useChinaClock(){
  const [now,tick]=useState(()=>Date.now());
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    const sync=()=>{
      clearTimeout(timer);
      const instant=Date.now();
      tick(instant);
      timer=setTimeout(sync,60000-instant%60000+60);
    };
    const sub=AppState.addEventListener('change',s=>{if(s==='active')sync()});
    sync();
    return ()=>{clearTimeout(timer);sub.remove()};
  },[]);
  return now;
}

export function DayCompass({day,index,title,count,context,onReservations,targets,hotel,tonight,onCopy,openUrl,onShow,onSelect}:Props){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const now=useChinaClock(),clock=chinaClock(now);
  const [pick,showDays]=useState(false);
  const [map,directions]=useState<{address:string;from?:string}>();
  const [preferPlan,setPlan]=useState(false);
  const [earlierIndex,reviewEarlier]=useState<number>();
  const {next,earlier}=plannedTarget(targets,day,now);
  const pastBlock=earlierIndex!==undefined?earlier[earlierIndex]:undefined;
  const following=context?.days[index+1];
  const later:DayTarget|undefined=earlier.length&&!next?(tonight?{
    title:zh?'返回酒店':'Back to the hotel',label:zh?'已过计划游览时间':'After planned visits',
    address:tonight,icon:'bed',open:()=>directions({address:tonight})
  }:following?{
    title:following.name,label:zh?'明天的行程':'Tomorrow',icon:'calendar',open:()=>onSelect(index+1),
    hint:zh?'今天的计划时段已过。可回顾未标记的景点。':'Today’s scheduled visits have passed. You can still review them here.',
  }:{
    title:zh?'查看今日安排':'Review today’s plan',label:zh?'已过计划游览时间':'After planned visits',
    icon:'checklist',open:()=>reviewEarlier(0),
  }):undefined;
  const target=pastBlock?{...pastBlock,label:zh?'较早的安排':'Earlier in your plan',alert:true,
    hint:zh?'已过计划游览时段。出发前请核对开放与入场时间。':'The planned time has passed. Check hours and last entry before visiting.',
    visit:pastBlock.visit?()=>{reviewEarlier(undefined);pastBlock.visit?.()}:undefined}:next??later;
  const {priority,booking,minutes,active,rows,clash,tight,review}=dayFocus(context,day,now,target?.minutes);
  const past=day<clock.date;
  const showBooking=!!booking&&priority&&(!preferPlan||!target);
  const b=booking?.item;
  const timed=!!b&&active&&minutes!==undefined;
  const until=timed?(booking.current?(zh?'进行中':'In progress'):relativeTime(minutes,zh)):'';
  const openWallet=()=>onReservations(review&&!rows.length?undefined:(b?.date??day));
  const record=showBooking?b:undefined;
  const display:DayTarget|undefined=record?{
    icon:bookingStyle[record.kind].icon,title:record.title,
    label:until+' · '+bookingLabel(record,zh),address:record.address,
    hint:clash?(zh?'预订时间重叠，请核对。':'Reservations overlap. Check your times.'):
      tight&&!booking?.current&&record.address!==target?.address?
        (zh?'游览'+target?.title+'约需 '+durationText(target!.minutes!,true)+'。请先核对出发时间。':target?.title+' takes about '+durationText(target!.minutes!,false)+'. Check your departure time first.'):undefined,
    alert:clash||tight,open:openWallet,
  }:past?undefined:target;
  const change=(i:number)=>{reviewEarlier(undefined);setPlan(false);showDays(false);onSelect(i)};
  const dayLabel=zh?'第 '+(index+1)+' 天':'Day '+(index+1);
  const today=context?.days.findIndex(d=>d.date===clock.date)??-1;
  const daySelect=!!context&&context.days.length>1;
  const arrow=(next:boolean)=>{
    const disabled=next?index>=count-1:index===0;
    return <Pressable accessibilityRole="button" accessibilityState={{disabled}}
      accessibilityLabel={t(next?'Next day':'Previous day')} disabled={disabled} onPress={()=>change(index+(next?1:-1))}
      style={({pressed})=>[common.row,{minWidth:44,minHeight:44,borderRadius:22,justifyContent:'center',
        backgroundColor:palette.photoGlass,borderColor:palette.photoLine,borderWidth:1,opacity:disabled?.34:pressed?.7:1}]}>
      <Icon name={next?'right':'left'} color={palette.onPhoto} size={19}/>
    </Pressable>;
  };
  const note=review?(zh?'有预订需要核对':'Review saved times'):rows.length?
    (zh?'预订时间表':'Reservations')+' · '+rows.length:(zh?'记下预订':'Add reservation');
  return <View style={[depth.card,{overflow:'hidden',borderRadius:22,backgroundColor:palette.paper}]}>
    <View style={{minHeight:174,justifyContent:'space-between',gap:12,padding:12,paddingBottom:16}}>
      <TodayScene period={active?clock.period:'day'}/>
      <View style={[common.row,{gap:4,alignItems:'flex-start'}]}>
        <Pressable accessibilityRole={daySelect?'button':undefined} disabled={!daySelect}
          accessibilityLabel={daySelect?(zh?'选择日期':'Choose day'):undefined} onPress={()=>showDays(true)}
          style={({pressed})=>[common.row,{flex:1,gap:4,minHeight:44,paddingLeft:3},pressed&&{opacity:.75}]}>
          <T raw kind="label" style={{flexShrink:1,color:palette.onPhoto,fontSize:15,lineHeight:20}}>
            {active?(zh?'今天':'Today'):past?(zh?'已结束':'Recap'):(zh?'预览':'Preview')} · {dayLabel}
          </T>
          {daySelect&&<Icon name="down" color={palette.onPhoto} size={15}/>}
        </Pressable>
        {count>1&&<>{arrow(false)}{arrow(true)}</>}
      </View>
      <View style={{gap:4,alignSelf:'flex-start',maxWidth:'73%',paddingLeft:4}}>
        <T raw kind="label" style={{color:palette.onPhoto,fontSize:16,lineHeight:21}}>{title}</T>
        <T raw kind="heading" style={{color:palette.onPhoto,fontSize:active?44:28,letterSpacing:active?-1.4:-.7,lineHeight:active?49:33,fontVariant:['tabular-nums']}}>
          {active?clock.time:formatDate(day,false,lang)}
        </T>
        <T raw kind="small" style={{color:palette.photoSoft,fontWeight:'600'}}>
          {active?(zh?'中国时间 · ':'China time · ')+formatDate(day,false,lang):new Intl.DateTimeFormat(zh?'zh-CN':'en-US',{weekday:'long',timeZone:'UTC'}).format(new Date(day+'T00:00Z'))}
        </T>
      </View>
    </View>
    {!active&&today>=0&&<Button icon="locate" mode="plain" style={{alignSelf:'center'}} onPress={()=>change(today)}>{zh?'回到今天':'Back to today'}</Button>}
    {display&&<View style={{padding:16,paddingBottom:8,gap:12}}>
      <Pressable accessibilityRole={display.open?'button':undefined} onPress={display.open} disabled={!display.open}
        style={({pressed})=>[common.row,{gap:12,minHeight:52},pressed&&{opacity:.72}]}>
        {display.stop?<StopArt stop={display.stop} style={{width:55,height:62,borderRadius:radius.image,backgroundColor:palette.tint}}/>:
          <View style={{backgroundColor:record?bookingStyle[record.kind].ink:palette.tint,borderRadius:16,
            width:46,height:49,justifyContent:'center',alignItems:'center'}}>
            <Icon name={display.icon} color={record?palette.onPhoto:palette.accent} size={22}/>
          </View>}
        <View style={{flex:1,gap:3}}>
          <T raw kind="label" style={{color:record&&display.alert?palette.warning:palette.accent}}>{display.label}</T>
          <T raw kind="heading" style={{fontSize:20,lineHeight:25,letterSpacing:-.48}}>{display.title}</T>
        </View>
        {display.open&&<Icon name="chevron" size={17} color={palette.muted}/>}
      </Pressable>
      {!!display.address&&<T raw selectable style={{fontSize:20,lineHeight:29,fontWeight:'600',color:palette.ink}}>{display.address}</T>}
      {!!display.hint&&<T raw kind="small" style={display.alert?{color:palette.warning}:undefined}>{display.hint}</T>}
      {!!display.address&&<View style={{...common.wrap,gap:8}}>
        <Button icon="navigate" style={{flex:1,minWidth:112,paddingHorizontal:8,minHeight:46}}
          onPress={()=>directions({address:display.address!,from:display.from})}>Navigate</Button>
        <Button mode="soft" style={{flex:1,minWidth:114,paddingHorizontal:8,minHeight:46}}
          onPress={()=>onShow(display.title,'请带我去 '+display.address+'，谢谢！')}>Show to driver</Button>
      </View>}
      {active&&display.visit&&<Button mode="plain" icon="check" style={{alignSelf:'center'}} onPress={display.visit}>Mark visited</Button>}
    </View>}
    {!!earlier.length&&!showBooking&&<View style={{marginHorizontal:16}}>
      <Button mode="plain" icon={pastBlock?'right':'time'} style={{alignSelf:'center'}}
        onPress={()=>reviewEarlier(earlierIndex===undefined?0:earlierIndex<earlier.length-1?earlierIndex+1:undefined)}>
        {pastBlock?(earlierIndex!<earlier.length-1?(zh?'下一条早些时候的安排':'Next earlier visit'):(zh?'回到当前安排':'Back to current plan')):
          (zh?'回顾之前的安排':'Review earlier visits')+' · '+earlier.length}
      </Button>
    </View>}
    {!!context&&(!showBooking||!!target)&&<View style={{marginHorizontal:16,borderTopWidth:display?1:0,borderColor:palette.separator,paddingVertical:4,gap:1}}>
      {showBooking&&!!target?<Button mode="plain" icon="route" style={{alignSelf:'center'}} onPress={()=>setPlan(true)}>
        {zh?'查看原定安排':'See planned stop'}
      </Button>:<Pressable accessibilityRole="button" onPress={()=>preferPlan&&priority?setPlan(false):openWallet()}
        accessibilityLabel={timed?until+' · '+b.time+' · '+b.title:note}
        style={({pressed})=>[common.row,{minHeight:46,gap:8},pressed&&{opacity:.64}]}>
        <Icon name="ticket" color={clash||review?palette.warning:palette.accent} size={18}/>
        <View style={{flex:1,gap:2,paddingVertical:4}}>
          {timed?<><T raw kind="label" style={{color:clash?palette.warning:palette.accent}}>{until} · {b.time}</T>
            <T raw numberOfLines={2} style={{fontWeight:'600',fontSize:15,lineHeight:20}}>{b.title}</T></>:
            <T raw kind="label" style={{color:review?palette.warning:palette.accent}}>{note}</T>}
        </View>
        <Icon name={timed||rows.length||review?'chevron':'plus'} size={16}/>
      </Pressable>}
    </View>}
    {map&&<Navigate {...{openUrl,hotel,...map}} onClose={()=>directions(undefined)}/>}
    {pick&&context&&<Sheet title={zh?'选择日期':'Choose day'} onClose={()=>showDays(false)} compact>
      {context.days.map((d,i)=><Pressable key={d.date} accessibilityRole="button" accessibilityState={{selected:i===index}} aria-pressed={i===index} onPress={()=>change(i)}
        style={({pressed})=>[common.row,{minHeight:58,paddingVertical:12,paddingHorizontal:12,borderRadius:16,
          backgroundColor:pressed||i===index?palette.tint:palette.paper}]}>
        <View style={{flex:1,gap:3}}>
          <T raw kind="label">{today===i?(zh?'今天':'Today'):zh?'第 '+(i+1)+' 天':'Day '+(i+1)} · {formatDate(d.date,false,lang)}</T>
          <T raw kind="card">{d.name}</T>
        </View>
        <Icon name={i===index?'done':'chevron'} size={17}/>
      </Pressable>)}
    </Sheet>}
  </View>;
}
