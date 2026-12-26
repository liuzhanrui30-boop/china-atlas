import {railDuration} from './durationText';
import {tripRange} from './dateText';
import {hotelStays} from './overnights';
import {Converted} from './MoneyDisplay';
import {useState} from 'react';
import {Pressable,useWindowDimensions,View} from 'react-native';
import {cities,type Place} from './catalog';
import {CostSummary,groupLabel,nightLabel,Stepper} from './CostSummary';
import {rangeCny} from './estimate';
import {CityTransit,DayBlock,StayBlock,TransferCard} from './JourneySteps';
import {useLanguage,useTranslate} from './language';
import {budgets,type RouteTemplate} from './planner';
import {PreparePreview} from './PreparePreview';
import {guideCopy,previewRoute,seasonalWarning} from './routeGuide';
import {guideTabs as tabs,type GuideState} from './guideState';
import {DiscoverPhoto} from './DiscoverPhoto';
import {TravelDates} from './TravelDates';
import {Button,common,GroupedList,HeroHeader,Icon,IconButton,ListRow,palette,Panel,SegmentedControl,Sheet,T} from './ui';

type Props={
  template:RouteTemplate;catalog:Place[];onBack:()=>void;onShare:()=>void;onFavorite:()=>void;favorite:boolean;
  onCity:(id:string)=>void;onPlace:(place:Place)=>void;openUrl:(url:string)=>void;onCopy:(value:string)=>void;
  state:GuideState;onChange:(value:GuideState)=>void;onPlan:()=>void;
};
export function RouteGuidePage({template,catalog,onBack,onShare,onFavorite,favorite,
    onCity,onPlace,openUrl,onCopy,state,onChange,onPlan}:Props){
  const {width}=useWindowDimensions(),wide=width>=890;
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const [options,edit]=useState(false);
  const {budget,start,people=1,tab}=state;
  const [advice, showAdvice] = useState(false);
  const rows = {
    Days: ['Day by day', 'calendar'], Transit: ['Getting around', 'train'],
    Stays: ['Where to stay', 'bed'], Prepare: ['Prepare', 'checklist'],
  } as const;
  const {trip,bases,legs,estimate,cover}=previewRoute(template,catalog,{budget,start,people});
  const {forWhom,length,watch}=guideCopy(template,zh);
  const warning=seasonalWarning(template,trip,zh);
  const notice=warning&&catalog.find(p=>p.id==='ice-snow-world')?.url;
  const {days}=template;
  const railCount=legs.length===0?(zh?'无需换城':'One base'):legs.length+(zh?' 次换城':legs.length===1?' transfer':' transfers');
  const dates=tripRange(start,trip.days.at(-1)!.date,lang);
  const overview=<Panel style={{gap:8}}>
    <T raw kind="card">{forWhom}</T>
    <T raw>{length}</T>
    <View style={common.rule}/>
    <View style={[common.row,{alignItems:'flex-start',gap:8}]}>
      <Icon name={warning?'weather':'flag'} size={17} color={warning?palette.warning:palette.accent}/>
      <T raw style={{flex:1,fontSize:15,lineHeight:22,color:palette.soft}}>{warning??watch}</T>
    </View>
    {!!notice&&<Button mode="plain" icon="external" onPress={()=>openUrl(notice)}>{zh?'冰雪大世界官方公告':'Official ice park notice'}</Button>}
  </Panel>;
  const settings=<>
    <T raw kind="small">{zh?'路线预览设置':'Route preview settings'}</T>
    <TravelDates start={start} days={days} onChange={value=>onChange({...state,start:value,dated:true})}/>
    <Stepper value={people} onChange={value=>onChange({...state,people:value})}/>
    <SegmentedControl options={budgets} value={budget} onChange={value=>onChange({...state,budget:value})}/>
  </>;
  return <View style={{gap:16}}>
    <HeroHeader title={template.name} artwork={<DiscoverPhoto cover={{route:template,scheduled:cover}} full/>} onBack={onBack}
      subtitle={bases.map(b=>t(cities[b.city].name)).join(' → ')}
      eyebrow={days+(zh?' 天 · ':' days · ')+nightLabel(days-1,zh)+' · '+railCount} rawSubtitle
      actions={<>
        <IconButton name="heart" selected={favorite} round label={favorite?'Unsave route':'Save route'} onPress={onFavorite}/>
        <IconButton name="share" round label="Share route" onPress={onShare}/>
      </>}/>
    <View style={{flexDirection:wide?'row-reverse':'column',gap:wide?20:12}}>
      {wide?<View style={{width:342,gap:12}}>
        <Panel style={{gap:12}}>
          {settings}
          <Button style={{alignSelf:'stretch'}} icon="calendar" onPress={onPlan}>Plan this route</Button>
        </Panel>
        <CostSummary estimate={estimate} expanded/>
      </View>:<Panel style={{gap:4,paddingVertical:12}}>
        <Pressable accessibilityRole="button" accessibilityHint={zh?'日期、人数与预算':'Dates, travellers and budget'}
          onPress={()=>edit(true)} style={({pressed})=>[common.row,{minHeight:54},pressed&&{opacity:.69}]}>
          <View style={{flex:1,gap:3}}>
            <T raw kind="label">{zh?'预览 · ':'Preview · '}{dates} · {groupLabel(people,zh)}</T>
            <T raw kind="card">{rangeCny(estimate.total,zh)}{estimate.preliminary?(zh?' 暂估小计':' subtotal'):(zh?' 预估':' est.')}</T>
            <Converted total={estimate.total}/>
          </View>
          <View style={{alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:palette.tint,width:40,height:40}}><Icon name="filters"/></View>
        </Pressable>
      </Panel>}
      <View style={[wide&&{flex:1,minWidth:0},{gap:12}]}>
        <T raw>{forWhom}</T>
        {template.cities.includes('lhasa') && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
        {warning && <T raw kind="label" style={{color: palette.warning}}>{warning}</T>}
        <GroupedList>
          {tabs.map(key => <ListRow key={key} icon={rows[key][1]} title={rows[key][0]} onPress={() => onChange({...state, tab: key})}/>)}
          <ListRow title="Before you book" icon="flag" onPress={() => showAdvice(true)}/>
        </GroupedList>
        {advice && <Sheet title="Before you book" onClose={() => showAdvice(false)}>{overview}</Sheet>}
        {tab && <Sheet key={tab} title={rows[tab][0]} onClose={() => onChange({...state, tab: undefined})}>
        {tab==='Days'&&<>
          {bases.map((base,i)=><View key={base.first} style={{gap:12}}>
            {i>0&&<Pressable accessibilityRole="button" style={[common.row,{gap:8,marginLeft:12,minHeight:44}]} onPress={()=>onChange({...state,tab:'Transit'})}>
              <Icon name="train" size={17}/><T kind="label" style={{flex:1}}>{cities[legs[i-1]!.from].name} → {cities[base.city].name} · {railDuration(legs[i-1]!.estimate,zh)}</T>
              <Icon name="chevron" size={16}/>
            </Pressable>}
            <DayBlock {...{base,trip,catalog,onCity,onPlace}}/>
          </View>)}
        </>}
        {tab==='Transit'&&<>
          <CityTransit city={trip.preferences.arrival} date={start} openUrl={openUrl}/>
          {legs.map((leg,i)=><TransferCard key={i} {...{leg,openUrl,onCopy}} date={bases[i+1]!.checkIn}/>)}
          {legs.length>0&&<T raw kind="small">{zh?'以上为列车时间参考，未含住宿地往返车站、安检和过关。':'Allow extra time to reach the station, clear security and cross borders where relevant.'}</T>}
        </>}
        {tab==='Stays'&&<>
          <T raw kind="card">{nightLabel(estimate.nights,zh)} · {rangeCny(estimate.hotel,zh)}{zh?' 住宿预留':' for lodging'}</T>
          {hotelStays(trip).map(base=><StayBlock key={base.first} {...{base,trip,openUrl}} rooms={estimate.rooms}/>)}
          {bases.at(-1)?.nights===0&&<T raw kind="small">{zh?'最后一天离开，不计住宿。':'The final day is a departure. No extra night is included.'}</T>}
        </>}
        {tab==='Prepare'&&<PreparePreview {...{trip,catalog,openUrl}}/>}
        <Button icon="calendar" mode="soft" style={{alignSelf:'stretch'}} onPress={onPlan}>Customise in planner</Button>
        </Sheet>}
      </View>
    </View>
    {options&&<Sheet title={zh?'日期与预算':'Dates & budget'} onClose={()=>edit(false)}>
      {settings}
      <CostSummary estimate={estimate} expanded/>
      <Button style={{alignSelf:'stretch'}} onPress={()=>edit(false)}>Done</Button>
    </Sheet>}
  </View>;
}
