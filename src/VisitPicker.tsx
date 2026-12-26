import {sightTitle} from './sightTitle';
import {durationText} from './durationText';
import {displayDate} from './dateText';
import {useMemo,useState} from 'react';
import {Pressable,View} from 'react-native';
import {cities,type Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import {formatDayTitle,formatDate,skipRemovedStop,type Trip} from './planner';
import {fullyClosed,shortAdmission} from './notices';
import {regionalDays,regionalGuide,type RegionId} from './regionPlan';
import type {RegionPlans} from './regionStore';
import {SightArt} from './SightArt';
import type {SavedTrip} from './tripsStore';
import {Button,common,GroupedList,Icon,ListRow,Panel,Sheet,T,palette} from './ui';
import {regionalKey} from './visit';
import {visitOptions,type BlockReason,type VisitSlot} from './visitFit';

const reasons:Record<BlockReason,[string,string]>={
  past:['This date or time has passed in China.','按中国当地时间，这一时段已过。'],
  closed:['Usual closing day or outside the season.','可能闭馆或处于淡季。'],
  skip:['Excluded in this plan. Edit the trip preferences to allow it.','已在此行程中排除，可先修改偏好。'],
  busy:['Too close to a saved reservation.','与已存预订冲突或间隔太短。'],
  late:['This visit would run past midnight.','这趟游览会跨到第二天。'],
  time:['Outside the hours in this guide.','与攻略中列出的开放时段不符。'],
  full:['Too little time, or too far from the other stops.','时间不足，或与当天的其他景点不在同一区域。'],
  held:['Kept the transfer, booking or personal plan in place.','保留已有换乘、预订或个人安排。'],
};
type Props={
  preferred?:string;place:Place;catalog:Place[];items:SavedTrip[];selected?:string;regions:RegionPlans;
  onClose:()=>void;onPlan:()=>void;onView:(id:string,index:number)=>void;
  onRegional:(id:RegionId,stop:number)=>void;
  commit:(id:string,previous:Trip,next:Trip)=>boolean;
};
const slotID=(s:VisitSlot)=>[s.index,s.when,s.removed?.id].join('/');
export function VisitPicker({preferred,place,catalog,items,selected,regions,onClose,onPlan,onView,onRegional,commit}:Props){
  const lang=useLanguage(),tr=useTranslate(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const key=regionalKey(place.id);
  const id=key?.slice(0,-1) as RegionId|undefined;
  const local=id&&regions[id]?.plan,stop=Number(key?.slice(-1));
  const regional=local?regionalDays(local).findIndex(d=>d.picks.includes(stop)):-1;
  const matching=items.filter(item=>item.trip.days.some(d=>d.city===place.city));
  const [chosen,choose]=useState(selected);
  const [other,switchTrip]=useState(false),[all,expand]=useState(false),[more,showWhy]=useState(false);
  const [picked,pick]=useState<string>(),[rev,update]=useState(0),[error,warn]=useState('');
  const [saved,done]=useState<{item:SavedTrip;slot:VisitSlot}>();
  const item=matching.find(entry=>entry.id===chosen)??matching[0];
  const result=useMemo(()=>item?visitOptions(item,place,catalog):undefined,[item,place,catalog,rev]);
  const {slots:ranked=[],existing=-1,blocked=[]}=result??{};
  const requested=ranked.find(s=>s.date===preferred&&!s.removed);
  const slots=requested?[requested,...ranked.filter(s=>s!==requested)]:ranked;
  const slot=slots.find(s=>slotID(s)===picked)??slots[0];
  const failed=t('Couldn’t save. Check storage or reopen the latest trip.','未能保存。请检查存储空间或重新打开最新行程。');
  const dayTitle=(i:number)=>formatDayTitle(i,item!.trip.days[i]!.date,lang);
  const view=(i:number)=>t('View day '+(i+1),'查看第 '+(i+1)+' 天');
  const plan=<Button mode={item||regional>=0?'plain':'primary'} icon="plus" style={{alignSelf:'stretch'}} onPress={onPlan}>
    {place.outing?.stay?t('Plan a separate stay','安排单独住宿'):t('Plan '+cities[place.city].name+' trip','规划'+cities[place.city].chinese+'行程')}
  </Button>;
  const regionLink=regional>=0&&id&&<Button mode="soft" icon="route" onPress={()=>onRegional(id,stop)}>
    {tr(regionalGuide(id).region.name)+' · '+view(regional)}
  </Button>;
  const notice=!!error&&<T raw style={{color:palette.warning}}>{error}</T>;
  if(saved)return <Sheet title={saved.slot.removed?t('Stop replaced','已替换景点'):t('Added to trip','已加入行程')} onClose={onClose}>
    <Panel>
      <View style={common.row}>
        <Icon name="done" color={palette.success} size={28}/>
        <View style={{flex:1,gap:3}}>
          <T kind="card">{sightTitle(place.name)}</T>
          <T raw>{formatDayTitle(saved.slot.index,saved.slot.date,lang)}</T>
          <T kind="small">{saved.slot.when}</T>
        </View>
      </View>
      {saved.slot.booked&&<T raw>{t('Review reservations in the updated day. No external booking changed.','请重新核对当天预订。外部订单不受影响。')}</T>}
      {notice}
    </Panel>
    <Button icon="calendar" onPress={()=>onView(saved.item.id,saved.slot.index)} style={{alignSelf:'stretch'}}>{view(saved.slot.index)}</Button>
    <Button mode="plain" icon="reset" onPress={()=>{
      if(!commit(saved.item.id,saved.slot.trip,saved.item.trip))return warn(failed);
      warn('');done(undefined);pick(undefined);update(n=>n+1);
    }}>{t('Undo change','撤销本次修改')}</Button>
  </Sheet>;
  if(other)return <Sheet title={t('Choose a trip','选择行程')} onClose={onClose}>
    <GroupedList>{matching.map(entry=><ListRow key={entry.id} title={entry.name}
      subtitle={displayDate(entry.trip.preferences.start,zh?'zh':'en')+' · '+entry.trip.days.length+t(' days',' 天')}
      icon={item===entry?'done':'calendar'} onPress={()=>{
        choose(entry.id);pick(undefined);switchTrip(false);expand(false);showWhy(false);warn('');
      }}/>)}</GroupedList>
    {regionLink}
    <Button mode="plain" icon="back" onPress={()=>switchTrip(false)}>Back</Button>
  </Sheet>;
  function submit(){
    if(!item||!slot)return;
    // Recheck dates at the moment of confirmation, even after a long pause.
    const valid=visitOptions(item,place,catalog).slots.find(s=>slotID(s)===slotID(slot));
    if(!valid){warn(t('This time changed. Review the new options.','这个时段已变化，请重新核对。'));pick(undefined);update(n=>n+1);return}
    const trip=valid.removed?skipRemovedStop(valid.trip,valid.removed.id):valid.trip;
    if(!commit(item.id,item.trip,trip))return warn(failed);
    warn('');done({item,slot:{...valid,trip}});
  }
  const footer=slot&&<View style={{gap:8}}>
    {notice}
    {(slot.booked||slot.removed)&&<T raw kind="small" style={{color:palette.warning,textAlign:'center'}}>{slot.removed?t('Replaces ','将替换 ')+tr(sightTitle(slot.removed.name)):t('Recheck your saved reservations.','请核对已有预订。')}</T>}
    <Button style={{alignSelf:'stretch'}} icon={slot.removed?'switch':'plus'} onPress={submit}>
      {slot.removed?t('Replace stop on day '+(slot.index+1),'替换第 '+(slot.index+1)+' 天的景点'):t('Add to day '+(slot.index+1),'加入第 '+(slot.index+1)+' 天')}
    </Button>
  </View>;
  return <Sheet title="Add to trip" onClose={onClose} footer={footer}>
    <View style={[common.row,{gap:12}]}>
      <SightArt place={place}/>
      <View style={{flex:1,gap:4}}>
        <T kind="card">{sightTitle(place.name)}</T>
        <T raw kind="small">{tr(place.outing?.stay?place.zone:cities[place.city].name)} · {durationText(place.minutes,zh)}</T>
        <T raw kind="small">{shortAdmission(place,item?.trip.days[existing]?.date??slot?.date??preferred,zh)}</T>
      </View>
    </View>
    {place.outing?.stay&&<T raw>{t('Book a separate stay. Allow a day per visit and check both connections.',
      '每个景点单独留一天，另订当地住宿并核对往返班次。')}</T>}
    {item&&<>
      <View style={[common.wrap,{justifyContent:'space-between'}]}>
        <View style={{flex:1,minWidth:148}}><T kind="label">{item.name}</T><T raw kind="small">{displayDate(item.trip.preferences.start,lang)}</T></View>
        {matching.length>1&&<Button mode="soft" icon="switch" onPress={()=>switchTrip(true)}>{t('Change','切换')}</Button>}
      </View>
      {existing>=0&&<Panel>
        <T raw kind="card">{t('Already in this trip','已在本行程中')}</T>
        <T raw>{dayTitle(existing)}</T>
        <Button icon="calendar" onPress={()=>onView(item.id,existing)}>{view(existing)}</Button>
      </Panel>}
      {slot&&<>
        {!!preferred&&!requested&&<T raw kind="small" style={{color:palette.warning}}>{t('No free slot on ','这一天没有空位 · ')+formatDate(preferred,true,lang)+t('. Review the alternatives below.','。请核对其他方案。')}</T>}
        <T raw kind="card">{slots[0]?.removed?t('Preview a swap','预览替换方案'):t('Find a time','选择时段')}</T>
        {(all?slots:slots.slice(0,3)).map((s,i)=>{
          const selected=s===slot;
          const caption=s.removed?t('Replace ','替换 ')+tr(s.removed.name):s.link?t('Same area as ','同区 · ')+tr(s.link.name):
            s.flexible?t('Check your train arrival','请核对列车到达时间'):s.trip.days[s.index]?.kind==='explore'?t('Free block','空闲时段'):
            s.trip.days[s.index]?.kind==='departure'?t('Before departure','离开前'):t('Arrival day','抵达当天');
          return <Pressable key={slotID(s)} accessibilityRole="button" accessibilityState={{selected}} aria-pressed={selected} onPress={()=>{pick(slotID(s));warn('')}}
            style={({pressed})=>[common.row,{borderWidth:1,borderRadius:22,padding:12,borderColor:selected?palette.accent:palette.line,
              backgroundColor:selected?palette.tint:palette.paper,opacity:pressed?.72:1}]}>
            <View style={{flex:1,gap:4}}>
              <T raw kind="label">{dayTitle(s.index)}</T>
              <View style={common.wrap}>
                <T kind="card">{s.when}</T>{!s.flexible&&<T raw kind="small">{t('est.','预估')}</T>}
                {!i&&(requested||s.rank<130)&&!s.removed&&<T raw kind="small" style={{fontWeight:'700',color:palette.info}}>{requested?t('Your date','所选日期'):t('Best fit','推荐')}</T>}
              </View>
              <T raw kind="small" style={s.removed?{color:palette.warning}:undefined}>{caption}</T>
            </View>
            {selected?<Icon name="done" size={23}/>:<View style={{width:23,height:23,borderRadius:10,borderWidth:1,borderColor:palette.muted}}/>}
          </Pressable>;
        })}
        {slots.length>3&&<Button mode="plain" icon={all?'up':'down'} onPress={()=>{if(all)pick(undefined);expand(!all)}}>{all?t('Show less','收起'):t('All '+slots.length+' options','全部 '+slots.length+' 个选项')}</Button>}
        <View style={{gap:8}}>
          {!!slot.removed&&<T raw style={{color:palette.warning}}>{t('Remove ','移除 ')+tr(sightTitle(slot.removed.name))+t(' from this itinerary. Check any separate bookings.','。请另行核对相关外部订单。')}</T>}
          {slot.booked&&<T raw style={{color:palette.warning}}>{t('Bookings on this date will need review. No orders will change.','当天预订需要重新核对，外部订单不变。')}</T>}
          {slot.custom&&<T raw>{t('Check the timing of your personal notes.','请核对个人安排时间。')}</T>}
          {slot.link&&<T raw kind="small">{t('Includes an estimated 25 minutes between stops.','景点之间暂按 25 分钟预留。')}</T>}
          <T raw kind="small">{t('Estimated local times. Confirm hours, transport and ticket availability before you go.','均为当地时间预估，出发前请确认开放时间、交通和余票。')}</T>
        </View>
      </>}
      {!!blocked.length&&<>
        {!slot&&<T raw kind="card">{t('No suitable time in this trip','本行程暂无合适时段')}</T>}
        {slot&&<Button mode="plain" icon={more?'up':'down'} onPress={()=>showWhy(!more)}>{t('Why other dates don’t fit','查看其他日期的限制')}</Button>}
        {(!slot||more)&&<GroupedList>{blocked.map(b=><ListRow key={b.date} icon="time" title={formatDate(b.date,true,lang)}
          subtitle={fullyClosed(place.id,b.date)?t('Closed on this date.','当日暂停开放。'):reasons[b.reason][zh?1:0]}/>)}</GroupedList>}
      </>}
    </>}
    {!item&&regional<0&&<T>You have no saved trip for this city.</T>}
    {!slot&&notice}
    {regionLink}
    {plan}
  </Sheet>;
}
