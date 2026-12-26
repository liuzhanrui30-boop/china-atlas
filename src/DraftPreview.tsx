import {outingPreview} from './outingSchedule';
import {travelLabel} from './outingPlan';
import {sightTitle} from './sightTitle';
import {durationText,railDuration} from './durationText';
import {TripNotices,VisitNotices} from './VisitNotices';
import {cityVisits,fullyClosed,shortAdmission} from './notices';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,useWindowDimensions,View} from 'react-native';
import {makePlan,schedule,type PlanSpec} from './agent';
import {QuickEdit,type Edit} from './DayEdit';
import {addNight} from './planAdvice';
import {cities,sources,type Place} from './catalog';
import {DiscoverPhoto} from './DiscoverPhoto';
import {StopArt} from './StopArt';
import {useLanguage,useTranslate} from './language';
import {formatDate,type Trip} from './planner';
import {tripRange} from './dates';
import {DraftPhoto} from './DraftStrip';
import {hotelFor,hotelStays,staysFor} from './overnights';
import {preparation,taskDate,taskHeading} from './preparation';
import {TrainPartner} from './PartnerButton';
import {StaySearch} from './StaySearch';
import {estimateTrip} from './estimate';
import {CostSummary,nightLabel,groupLabel} from './CostSummary';
import {Button,common,depth,Icon,palette,Panel,Sheet,T} from './ui';

type Links={openUrl:(url:string)=>void;onCopy:(value:string)=>void};
type PlanProps={trip:Trip;catalog:Place[]};
const tabs=['Days','Stays','Budget','Prepare'] as const;
type Tab=typeof tabs[number];

function PreviewTabs({tab,choose}:{tab:Tab;choose:(tab:Tab)=>void}){
  const {width,fontScale}=useWindowDimensions();
  const stacked=fontScale>1.2;
  return <View accessibilityRole="tablist" style={[styles.tabs,stacked&&{flexWrap:'wrap'}]}>
    {tabs.map((label,i)=>{
      const selected=tab===label;
      return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected}} aria-selected={selected}
        onPress={()=>choose(label)}
        style={[styles.tab,stacked?{width:'50%'}:{flex:i===3?1.23:i===2?1.07:1},selected&&[styles.white,depth.card]]}>
        <T kind="label" style={{textAlign:'center',color:selected?palette.ink:palette.muted,fontSize:width<360?13:15}}>{label}</T>
      </Pressable>;
    })}
  </View>;
}

function DayPhoto({trip,index,chooseDay,onSelect}:{trip:Trip;index:number;chooseDay:()=>void;onSelect:(index:number)=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const day=trip.days[index]!,n=trip.days.length;
  const small=useWindowDimensions().width<365;
  const names={rail:zh?'换城日':'Transfer',explore:zh?'游览':'Explore',arrival:zh?'抵达':'Arrival',departure:zh?'离开':'Departure'};
  const label=zh?'第 '+(index+1)+' 天 / 共 '+n+' 天':'Day '+(index+1)+' of '+n;
  return <View style={[styles.hero,{minHeight:small?134:165}]}>
    <DraftPhoto city={day.city}/>
    <View style={[common.row,{justifyContent:'space-between',gap:8}]}>
      {([-1,0,1] as const).map(offset=>{
        const previous=offset===-1;
        const disabled=offset+index<0||offset+index>=n;
        if(!offset)return <Pressable key="picker" accessibilityRole="button" accessibilityLabel={zh?'选择日期':'Choose day'}
          onPress={chooseDay} style={[styles.circle,common.row,{gap:8,paddingHorizontal:12,flexShrink:1}]}>
          <T raw kind="label" style={{color:palette.deep,fontSize:15,flexShrink:1}}>{label}</T>
          <Icon name="down" size={15} color={palette.deep}/>
        </Pressable>;
        return <Pressable key={offset} accessibilityRole="button" accessibilityLabel={t(previous?'Previous day':'Next day')}
          accessibilityState={{disabled}} disabled={disabled} onPress={()=>onSelect(index+offset)}
          style={({pressed})=>[styles.circle,{width:44,opacity:disabled?.52:pressed?.76:1}]}>
          <Icon name={previous?'back':'chevron'} color={palette.deep} size={20}/>
        </Pressable>;
      })}
    </View>
    <View style={{gap:3,paddingHorizontal:4,paddingBottom:3}}>
      <T kind="heading" style={{fontSize:small?28:28,lineHeight:small?32:37,letterSpacing:-.7,color:palette.onPhoto}}>{travelLabel(trip.days,index,zh)??cities[day.city].name}</T>
      <T raw style={{fontWeight:'500',color:palette.onPhoto,fontSize:15,lineHeight:20}}>{formatDate(day.date,true,lang)} · {names[day.kind]}</T>
    </View>
  </View>;
}

function DaysIndex({trip,catalog,index,onSelect}:PlanProps&{index:number;onSelect:(index:number)=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  return <Panel style={{gap:0,padding:8}}>
    {trip.days.map((day,i)=>{
      const stops=day.stops.map(id=>t(sightTitle(catalog.find(c=>c.id===id)?.name??id)));
      const journey=travelLabel(trip.days,i,zh);
      const city=journey??t(cities[day.city].name);
      const title=(zh?'第 '+(i+1)+' 天':'Day '+(i+1))+' · '+city;
      const detail=day.rail?t(cities[day.rail.from].name)+' → '+city:stops.join(' · ')||
        (journey&&day.kind==='arrival'?(zh?'先提取行李，再去车站':'Collect bags, then go to the station'):
        journey&&day.kind==='departure'?(zh?'返程后取行李，预留登乘时间':'Pick up bags and allow time to board'):
        journey?(zh?'全天留给交通':'Full day for travel'):day.kind==='departure'?(zh?'离开':'Departure'):(zh?'自由活动':'Flexible time'));
      return <Pressable key={day.date} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{selected:i===index}} aria-pressed={i===index}
        onPress={()=>onSelect(i)} style={({pressed})=>[common.row,styles.dayRow,(pressed||index===i)&&{backgroundColor:palette.tint}]}>
        <DiscoverPhoto cover={{city:day.city}} style={styles.thumb}/>
        <View style={{flex:1,gap:2}}>
          <T raw kind="label">{title} · {formatDate(day.date,false,lang)}</T>
          <T raw kind="small" numberOfLines={2}>{detail}</T>
        </View><Icon name={index===i?'check':'chevron'} size={16}/>
      </Pressable>;
    })}
  </Panel>;
}

function AgendaStop({place,date,when,onCopy,openUrl}:Links&{place:Place;date:string;when:string}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const [open,toggle]=useState(false);
  return <View style={{gap:8}}>
    <Pressable accessibilityRole="button" accessibilityLabel={t(sightTitle(place.name))} accessibilityState={{expanded:open}} aria-expanded={open}
      onPress={()=>toggle(!open)} style={({pressed})=>[common.row,{gap:12,opacity:pressed?.7:1}]}>
      <StopArt stop={place} style={styles.thumb}/>
      <View style={{flex:1,gap:2}}>
        <T raw kind="label">{t(when)} · {durationText(place.minutes,zh)}</T>
        <T kind="card" style={{fontSize:16,lineHeight:21}}>{sightTitle(place.name)}</T>
        <T raw kind="small">
          {t(place.zone)}{place.reservation?(zh?' · 需查预约':' · Check booking'):''}
        </T>
      </View><Icon name={open?'up':'down'} size={16} color={palette.muted}/>
    </Pressable>
    {open&&<View style={styles.reveal}>
      <T>{place.note}</T>
      <T raw kind="small">{shortAdmission(place,date,zh)}</T>
      {!!place.hours&&<T kind="small">{place.hours}</T>}
      {!!place.reservation&&<T kind="small">{place.reservation}</T>}
      <T raw selectable style={{fontWeight:'500'}}>{place.address}</T>
      <View style={common.wrap}>
        <Button mode="soft" icon="copy" onPress={()=>onCopy(place.address)}>{zh?'复制地址':'Copy address'}</Button>
        <Button mode="plain" icon="external" onPress={()=>openUrl(place.url)}>{zh?'参观信息':'Visitor info'}</Button>
      </View>
    </View>}
  </View>;
}

function Agenda({trip,catalog,index,draft,choose,openUrl,onCopy}:Links&PlanProps&{
  index:number;draft:PlanSpec;choose:(tab:Tab)=>void;
}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const day=trip.days[index]!,leg=day.rail;
  const stay=hotelStays(trip).find(s=>s.first<=index&&index<s.first+s.nights);
  const example=outingPreview(trip,catalog,zh?'zh':'en',index);
  const rows=schedule(day,catalog,draft.startHour).map(row=>({...row,when:example?.times.get(row.place.id)??row.when})).filter(r=>!fullyClosed(r.place.id,day.date));
  const arrival=day.kind==='arrival',departure=day.kind==='departure';
  return <Panel style={{gap:12,padding:16}}>
    {leg&&<View style={{gap:8}}>
      <View style={common.row}>
        <Icon name={leg.compareFlights?'plane':'train'} size={19}/>
        <T raw kind="card" style={{flex:1}}>{t(cities[leg.from].name)} → {t(cities[leg.to].name)}</T>
      </View>
      <T kind="label">{railDuration(leg.estimate,zh)}</T>
      <View style={{gap:4}}>
        {[leg.leaving,leg.arriving].map((station,i)=>
          <View key={i} style={[common.row,{gap:8}]}>
            <View style={{width:9,height:9,borderRadius:999,backgroundColor:i?palette.accentFill:palette.paper,borderWidth:2,borderColor:palette.accent}}/>
            <T raw selectable style={{flex:1,fontSize:15,lineHeight:21}}>{station}</T>
          </View>)}
      </View>
      <T raw kind="small">{leg.compareFlights?(zh?'也可以比较航班。':'Compare flights too. '):''}
        {zh?'以上为参考车站，请以车票上的站名和车次为准。':'Suggested stations. Confirm both against the actual ticket.'}</T>
      {departure&&<T style={{color:palette.warning}}>Your return transfer and departure fall on the same day. Check the connection before booking.</T>}
      <Button mode="soft" icon="external" onPress={()=>openUrl(sources.train)}>{zh?'前往 12306 查车次':'Check trains on 12306'}</Button>
      <TrainPartner leg={leg} date={day.date} openUrl={openUrl}/>
    </View>}
    {!leg&&!example?.journey&&(departure||arrival)&&<View style={[common.row,{gap:8}]}>
      <Icon name={arrival?'trip':'plane'} size={19} color={palette.muted}/>
      <T raw kind="small" style={{flex:1}}>{arrival?(zh?'抵达后先寄放行李，预留办理入住的时间。':'Leave time for bags and hotel check-in.'):
        (zh?'预留退房、取行李和前往车站或机场的时间。':'Leave time for checkout, bags and your onward journey.')}</T>
    </View>}
    {!rows.length&&!leg&&<T raw kind="card">{example?.journey??(zh?'自由活动':'Flexible time')}</T>}
    <VisitNotices visits={cityVisits([day],catalog)} openUrl={openUrl}/>
    {rows.map(({place,when},i)=><View key={place.id} style={leg||arrival||departure||i?styles.divider:undefined}>
      <AgendaStop date={day.date} {...{place,when,openUrl,onCopy}}/>
    </View>)}
    {day.agent?.note&&<T raw selectable>{day.agent.note}</T>}
    {stay&&<Pressable accessibilityRole="button" accessibilityLabel={zh?'今晚住哪':'Where to stay tonight'}
      onPress={()=>choose('Stays')} style={[styles.divider,common.row,{gap:8,minHeight:52}]}>
      <Icon name="bed" size={20} color={palette.accent}/>
      <View style={{flex:1,gap:1}}>
        <T raw kind="small">{zh?'今晚住哪':'Overnight'}</T>
        <T kind="card" style={{fontSize:15,lineHeight:20}}>{hotelFor(trip,stay).area}</T>
      </View>
      <Icon name="chevron" size={16} color={palette.muted}/>
    </Pressable>}
  </Panel>;
}

function StayCards({trip,catalog,draft,onChange,openUrl,index}:PlanProps&Pick<Links,'openUrl'>&{draft:PlanSpec;onChange:Edit;index:number}){
  const [editing,toggle]=useState<number>(),[search,set]=useState<number>();
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const e=estimateTrip(trip,catalog);
  const stays=hotelStays(trip);
  const selected=stays.findIndex(s=>s.nights&&s.first<=index&&index<=s.last);
  const options=stays.map((s,i)=>({s,i})).filter(row=>row.s.nights);
  if(selected>0)options.sort((a,b)=>Number(b.i===selected)-Number(a.i===selected));
  if(!options.length)return <Panel><T raw>{zh?'当天离开，无需过夜。':'You leave the same day. No overnight stay is needed.'}</T></Panel>;
  const candidate=(()=>{
    if(editing===undefined)return;
    const block=staysFor(trip.days).findIndex(b=>b.first<=stays[editing]!.first&&b.last>=stays[editing]!.first);
    try{return addNight(draft,block,catalog)}catch{return}
  })();
  const end=candidate?makePlan(candidate,catalog).days.at(-1)!.date:undefined;
  return <>
    <T raw kind="small">{groupLabel(e.people,zh)} · {nightLabel(e.nights,zh)} · {e.rooms}{zh?' 间房':e.rooms===1?' room':' rooms'}</T>
    {options.map(({s,i})=>{
      const hotel=hotelFor(trip,s);
      if(s.away)return <Panel key={s.checkIn}>
        <T raw kind="card">{t(hotel.area)+' · '+nightLabel(s.nights,zh)}</T>
        <T raw>{tripRange(s.checkIn,s.checkOut,lang)}</T>
        <T>{hotel.detail}</T>
      </Panel>;
      const name=t(cities[s.city].name);
      return <Panel key={s.checkIn} style={[{gap:12},i===selected?{borderWidth:1,borderColor:palette.accentLine}:{}]}>
        <View style={common.row}>
          <DiscoverPhoto cover={{city:s.city}} style={styles.thumb}/>
          <View style={{flex:1,gap:2}}>
            <T raw kind="card">{name} · {nightLabel(s.nights,zh)}</T>
            <T raw kind="small">{tripRange(s.checkIn,s.checkOut,lang)}</T>
          </View>
        </View>
        <T kind="label" style={{fontSize:15,lineHeight:20}}>{hotel.area}</T>
        <T>{hotel.detail}</T>
        <Button mode="soft" icon="bed" onPress={()=>set(search===i?undefined:i)}>
          {search===i?(zh?'收起酒店搜索':'Hide hotel search'):(zh?'搜索酒店':'Search hotels')}
        </Button>
        {search===i&&<StaySearch {...{hotel,openUrl,guests:e.people,rooms:e.rooms,city:s.city,start:s.checkIn,end:s.checkOut}}/>}
        {draft.days<30&&<Button mode="plain" icon={editing===i?'minus':'plus'} onPress={()=>toggle(editing===i?undefined:i)}>
          {editing===i?t('Cancel'):(zh?'在'+name+'多住一晚':'Add a night in '+name)}
        </Button>}
        {editing===i&&(candidate&&end?<View style={styles.reveal}>
          <T raw>{zh?'之后行程顺延一天，新离开日为 '+end+'。酒店和车票不会自动改动。':
            'Later days move back one day. Leave on '+end+'. Hotel and train bookings stay unchanged.'}</T>
          <Button onPress={()=>{onChange(candidate,zh?'在'+name+'增加一晚，离开日调整为 '+end+'。':
            'One more night in '+name+'. New departure · '+end);toggle(undefined);set(undefined)}}>
            {zh?'确认多住一晚':'Confirm extra night'}
          </Button>
        </View>:<T raw style={{color:palette.warning}}>{zh?'改期后有景点无法安排，请换一站或修改景点。':
          'A later stop would no longer fit. Try a different stay or move that stop first.'}</T>)}
      </Panel>;
    })}
  </>;
}

function Checks({trip,catalog,openUrl}:PlanProps&Pick<Links,'openUrl'>){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const tasks=preparation(trip,catalog,lang).tasks;
  const [active,toggle]=useState<string|undefined>(tasks[0]?.id);
  return <>
    <T raw kind="small">{zh?'以下为建议核对日期。保存后可在行前清单勾选进度，预约时间以官方公告为准。':
      'These are suggested review dates. Confirm official booking windows. Save your trip to track progress.'}</T>
    <TripNotices {...{trip,catalog,openUrl}}/>
    <Panel style={{gap:0,paddingVertical:2}}>
      {tasks.map((item,i)=>{
        const title=taskHeading(trip,item,zh,t),open=item.id===active;
        return <View key={item.id} style={i?{borderTopWidth:1,borderColor:palette.separator}:undefined}>
          <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded:open}} aria-expanded={open}
            onPress={()=>toggle(open?undefined:item.id)}
            style={[common.row,{gap:12,paddingVertical:12,minHeight:55}]}>
            <Icon name={item.id.startsWith('hotel-')?'bed':item.id.startsWith('rail-')?'train':item.id.startsWith('book-')?'ticket':'kit'} size={19}/>
            <View style={{flex:1,gap:2}}>
              <T raw kind="label">{taskDate(item,zh)}</T>
              <T raw kind="card" style={{fontSize:15,lineHeight:21}}>{title}</T>
            </View>
            <Icon name={open?'up':'down'} size={16} color={palette.muted}/>
          </Pressable>
          {open&&<View style={{gap:8,paddingBottom:12}}>
            <T>{item.detail}</T>
            {!!item.url&&<Button mode="soft" icon="external" onPress={()=>openUrl(item.url!)}>{item.link??'Visitor information'}</Button>}
          </View>}
        </View>;
      })}
    </Panel>
  </>;
}

export function DraftPreview({trip,catalog,draft,openUrl,onCopy,initialDay,saved,onSave,onChange,onAsk,onClose,onUndo,changeLabel}:Links&PlanProps&{
  onUndo?:()=>void;changeLabel?:string;draft:PlanSpec;initialDay:number;saved?:boolean;onSave:()=>void;onChange:Edit;onAsk:(day:number)=>void;onClose:()=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const [tab,setTab]=useState<Tab>('Days');
  const [day,pick]=useState(initialDay);
  const [indexOpen,show]=useState(false);
  const index=Math.min(day,trip.days.length-1);
  const choose=(next:Tab)=>{show(false);setTab(next)};
  const select=(i:number)=>{pick(i);show(false)};
  const estimate=useMemo(()=>estimateTrip(trip,catalog),[trip,catalog]);
  const dayTitle=(zh?'行程预览':'Trip preview');
  const date=tripRange(draft.start,trip.days.at(-1)!.date,lang);
  return <Sheet expanded title={dayTitle} detail={date+' · '+groupLabel(estimate.people,zh)} onClose={onClose}
    footer={<View style={[common.row,{gap:8}]}>
      {onUndo&&<Button mode="soft" icon="reset" onPress={onUndo}>{zh?'撤销':'Undo'}</Button>}
      <Button style={{flex:1,minHeight:48}} icon="check" disabled={saved} onPress={onSave}>{saved?(zh?'已保存':'Saved'):'Save to My trip'}</Button>
    </View>}>
    {!!changeLabel&&<View accessibilityLiveRegion="polite" style={[common.row,{gap:8}]}>
      <Icon name="done" size={16} color={palette.success}/><T raw kind="small" style={{flex:1,color:palette.success}}>{changeLabel}</T>
    </View>}
    <PreviewTabs tab={tab} choose={choose}/>
    {tab==='Days'&&(indexOpen?<>
      <View style={[common.row,{justifyContent:'space-between'}]}>
        <T raw kind="card">{zh?'选择日期':'Choose day'}</T>
        <Button mode="plain" onPress={()=>show(false)}>Cancel</Button>
      </View>
      <DaysIndex {...{trip,catalog,index,onSelect:select}}/>
    </>:<>
      <DayPhoto {...{trip,index,onSelect:select,chooseDay:()=>show(true)}}/>
      <Agenda key={trip.days[index]!.date} {...{trip,catalog,index,draft,choose,onCopy,openUrl}}/>
      <QuickEdit key={JSON.stringify([index,draft.details[index],draft.details.length])} {...{trip,draft,catalog,index,onChange,onAsk:()=>onAsk(index+1)}}/>
      <T raw kind="small">{zh?'时间仅供参考，出发前请核对开放时段、交通和门票。':'Times are suggestions. Verify opening hours, transfers and tickets.'}</T>
    </>)}
    {tab==='Stays'&&<StayCards {...{trip,catalog,draft,onChange,openUrl,index}}/>}
    {tab==='Budget'&&<CostSummary expanded estimate={estimate}/>}
    {tab==='Prepare'&&<Checks {...{trip,catalog,openUrl}}/>}
  </Sheet>;
}

const styles=StyleSheet.create({
  tabs:{borderRadius:22,backgroundColor:palette.track,padding:3,flexDirection:'row'},
  tab:{minHeight:41,alignItems:'center',justifyContent:'center',borderRadius:16},
  white:{backgroundColor:palette.paper},
  hero:{borderRadius:22,overflow:'hidden',padding:12,gap:20,justifyContent:'space-between'},
  circle:{minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:palette.glassSolid},
  dayRow:{borderRadius:16,gap:8,paddingHorizontal:8,paddingVertical:12},
  thumb:{width:49,height:53,borderRadius:16,backgroundColor:palette.tint,alignItems:'center',justifyContent:'center'},
  reveal:{borderRadius:16,padding:12,gap:8,backgroundColor:palette.pale},
  divider:{paddingTop:12,borderTopWidth:1,borderColor:palette.separator},
});
