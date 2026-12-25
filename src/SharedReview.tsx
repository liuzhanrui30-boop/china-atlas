import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {Button,common,Icon,SegmentedControl,T,palette} from './ui';
import {tripRange} from './dates';
import {images} from './regionMedia';
import {DraftPhoto} from './DraftStrip';
import {regionalDays,regionalGuide} from './regionPlan';
import {cities,type Place} from './catalog';
import {formatDate,tripRoute,type Trip} from './planner';
import {useLanguage} from './language';
import {sharedSummary,sharedChanges,type ReviewRoute,type SharedDay} from './sharedDays';
import {plannedStart} from './transfer';

export function SharedTitle({plan}:{plan:ReviewRoute}){
  const lang=useLanguage(),zh=lang==='zh';
  const area='id' in plan?regionalGuide(plan.id):undefined;
  const days='id' in plan?regionalDays(plan):plan.days;
  const people='id' in plan?plan.people:plan.preferences.people??1;
  const title='id' in plan?(zh?area!.region.chinese:area!.region.name):
    tripRoute(plan.preferences).map(city=>zh?cities[city].chinese:cities[city].name).join(' → ');
  const photo='id' in plan?area!.stops[plan.order[0]??0]?.key:undefined;
  const source=photo?images[photo]?.source:undefined;
  const first=days[0]?.date,last=days.at(-1)?.date;
  return <View style={[common.row,{gap:12}]}>
    <View style={{width:67,height:79,borderRadius:16,overflow:'hidden'}}><DraftPhoto city={'id' in plan?undefined:plan.preferences.arrival} source={source} stop={photo}/></View>
    <View style={{flex:1,gap:3}}>
      <T raw kind="card">{title}</T>
      {first&&last&&<T raw kind="label">{tripRange(first,last,lang)}</T>}
      <T raw kind="small">{days.length+(zh?' 天':days.length===1?' day':' days')+' · '+people+(zh?' 人':people===1?' traveller':' travellers')}</T>
    </View>
  </View>;
}

export function TimeChoice({trip,checked,onChange,disabled}:{trip?:Trip;checked:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
  const zh=useLanguage()==='zh';
  if(!trip?.days.some(d=>plannedStart(d,trip)))return null;
  const label=zh?'包括自定游览时间':'Include planned start times';
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{checked,disabled}} aria-checked={checked}
    disabled={disabled} onPress={()=>onChange(!checked)} style={[common.row,{borderRadius:16,padding:12,backgroundColor:checked?palette.tint:palette.pale,gap:12}]}>
    <View style={{flex:1,gap:4}}>
      <T raw kind="label" style={{color:palette.ink}}>{label}</T>
      <T raw kind="small">{zh?'只包括每天第一站的计划时间。个人预订与备注保留在本机。':'First planned stop each day. Private reservations and notes stay here.'}</T>
    </View>
    <View style={{width:40,height:25,borderRadius:16,padding:3,backgroundColor:checked?palette.accentFill:palette.control,alignItems:checked?'flex-end':'flex-start'}}>
      <View style={{width:19,height:19,borderRadius:10,backgroundColor:palette.paper}}/>
    </View>
  </Pressable>;
}

const settings={
  budget:['Budget level','预算档位'],pace:['Pace','节奏'],party:['Travellers','同行人数'],
  transfers:['Arrival & departure','首尾日'],interests:['Interests','偏好'],priority:['Must-see','必去'],excluded:['Skip','跳过'],
};
type Props={incoming:ReviewRoute;catalog:Place[];device?:ReviewRoute;team?:boolean};
export function SharedReview({incoming,catalog,device,team}:Props){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [open,expand]=useState(false),[all,setAll]=useState(false);
  const next=sharedSummary(incoming,catalog,lang);
  const {days,daysChanged,settingsChanged,same,settings:fields}=sharedChanges(next,device?sharedSummary(device,catalog,lang):undefined);
  const differences=!!device&&!same;
  const title=same?t('Same itinerary','行程一致'):differences?t('Compare plans','对比行程'):t('Preview the days','逐日预览');
  const remote=team?t('Team','团队'):t('Shared','收到的行程');
  const local=t('This device','本机');
  const detail=differences?[
    daysChanged?t(daysChanged+(daysChanged===1?' day differs':' days differ'),daysChanged+' 天不同'):'',
    settingsChanged?t(settingsChanged+(settingsChanged===1?' preference':' preferences'),settingsChanged+' 项偏好不同'):'',
  ].filter(Boolean).join(' · '):t(next.days.length+(next.days.length===1?' day':' days'),next.days.length+' 天')+
    (next.days.some(d=>d.when)?t(' · Includes start times',' · 含计划时间'):'');
  const both=all||!differences;
  const none=t('Not included','未包含');
  const showLine=(d:SharedDay|undefined,side?:string,color?:string)=><View style={{gap:3}}>
    <T kind="label" raw style={{color:color??palette.info}}>{side?side+' · ':''}
      {d?formatDate(d.date,false,lang)+' · '+d.city:none}</T>
    {d&&<T raw style={{fontSize:15,lineHeight:22}}>{d.when?d.when+' · ':''}{d.stops}</T>}
  </View>;
  return <View style={{borderRadius:22,backgroundColor:palette.pale,paddingHorizontal:12}}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded:open}} aria-expanded={open} onPress={()=>expand(!open)}
      style={({pressed})=>[common.row,{paddingVertical:12,opacity:pressed?.7:1}]}>
      <View style={{backgroundColor:palette.paper,borderRadius:16,padding:8}}><Icon name={same?'done':device?'switch':'calendar'} size={22} color={same?palette.success:palette.accent}/></View>
      <View style={{flex:1,gap:2}}><T raw kind="card">{title}</T><T raw kind="small">{detail}</T></View>
      <Icon name={open?'up':'down'} size={17} color={palette.soft}/>
    </Pressable>
    {open&&<View style={{paddingBottom:12,gap:12}}>
      {differences&&<SegmentedControl options={['Differences','Full trip'] as const} value={all?'Full trip':'Differences'} onChange={v=>setAll(v==='Full trip')}/>}
      {!!device&&<T raw kind="small">{t('Compared by day number. Private bookings, hotels and expenses are left out.','按行程天数逐日对照，不包含私人预订、住宿地址和账本。')}</T>}
      {fields.filter(f=>both||f.changed).map(f=><View key={f.field} style={{gap:3}}>
        <T raw kind="label" style={{color:palette.soft}}>{settings[f.field][zh?1:0]}</T>
        {f.changed&&<T raw kind="small">{local} · {f.local||none}</T>}
        <T raw>{f.changed?remote+' · ':''}{f.next||none}</T>
      </View>)}
      {days.filter(d=>both||d.changed).map(d=><View key={d.index} style={{gap:8,padding:12,borderRadius:16,backgroundColor:palette.paper}}>
        <T raw kind="card">{t('Day '+(d.index+1),'第 '+(d.index+1)+' 天')}</T>
        {d.changed&&showLine(d.local,local,palette.muted)}
        {d.changed&&<View style={common.rule}/>}
        {showLine(d.next,d.changed?remote:undefined)}
      </View>)}
      <Button mode="plain" icon="up" onPress={()=>expand(false)}>{t('Close preview','收起预览')}</Button>
    </View>}
  </View>;
}
