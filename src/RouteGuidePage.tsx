import {Converted} from './MoneyDisplay';
import {useState} from 'react';
import {Pressable,useWindowDimensions,View} from 'react-native';
import {cities,type Place} from './catalog';
import {CostSummary,groupLabel,nightLabel,Stepper} from './CostSummary';
import {rangeCny} from './estimate';
import {CityTransit,DayBlock,StayBlock,TransferCard} from './JourneySteps';
import {useLanguage,useTranslate} from './language';
import {budgets,formatDate,templatePreferences,type Preferences,type RouteTemplate} from './planner';
import {PreparePreview} from './PreparePreview';
import {guideCopy,previewRoute,seasonalWarning} from './routeGuide';
import {routeCover} from './RoutesPage';
import {TravelDates} from './TravelDates';
import {Button,common,HeroHeader,Icon,IconButton,palette,Panel,SegmentedControl,Sheet,T} from './ui';

const tabs=['Days','Transit','Stays','Prepare'] as const;
export type GuideState=Pick<Preferences,'start'|'budget'|'people'>&{tab?:typeof tabs[number]};
export function guideDefaults(template:RouteTemplate,start?:string):GuideState{
  return {start:start??templatePreferences(template).start,budget:'Comfort',people:1};
}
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
  const {budget,start,people=1,tab='Days'}=state;
  const {trip,bases,legs,estimate,cover}=previewRoute(template,catalog,{budget,start,people});
  const {forWhom,length,watch}=guideCopy(template,zh);
  const warning=seasonalWarning(template,trip,zh);
  const {days}=template;
  const railCount=legs.length===0?(zh?'无需换城':'One base'):legs.length+(zh?' 次换城':legs.length===1?' transfer':' transfers');
  const dates=formatDate(start,false,lang)+' → '+formatDate(trip.days.at(-1)!.date,false,lang);
  const overview=<Panel style={{gap:9}}>
    <T raw kind="card">{forWhom}</T>
    <T raw>{length}</T>
    <View style={common.rule}/>
    <View style={[common.row,{alignItems:'flex-start',gap:8}]}>
      <Icon name={warning?'weather':'flag'} size={17} color={palette.warning}/>
      <T raw style={{flex:1,fontSize:15,lineHeight:22,color:palette.soft}}>{warning??watch}</T>
    </View>
  </Panel>;
  const settings=<>
    <TravelDates start={start} days={days} onChange={value=>onChange({...state,start:value})}/>
    <Stepper value={people} onChange={value=>onChange({...state,people:value})}/>
    <SegmentedControl options={budgets} value={budget} onChange={value=>onChange({...state,budget:value})}/>
  </>;
  return <View style={{gap:15}}>
    <HeroHeader title={template.name} image={routeCover(template,cover)} onBack={onBack}
      subtitle={bases.map(b=>t(cities[b.city].name)).join(' → ')}
      eyebrow={days+(zh?' 天 · ':' days · ')+nightLabel(days-1,zh)+' · '+railCount} rawSubtitle
      actions={<>
        <IconButton name="heart" selected={favorite} round label={favorite?'Unsave route':'Save route'} onPress={onFavorite}/>
        <IconButton name="share" round label="Share route" onPress={onShare}/>
      </>}/>
    <View style={{flexDirection:wide?'row-reverse':'column',gap:wide?22:14}}>
      {wide?<View style={{width:342,gap:14}}>
        <Panel style={{gap:11}}>
          {settings}
          <Button style={{alignSelf:'stretch'}} icon="calendar" onPress={onPlan}>Plan this route</Button>
        </Panel>
        <CostSummary estimate={estimate} expanded/>
      </View>:<Panel style={{gap:4,paddingVertical:10}}>
        <Pressable accessibilityRole="button" accessibilityLabel={zh?'日期、人数与预算':'Dates, travelers and budget'}
          onPress={()=>edit(true)} style={({pressed})=>[common.row,{minHeight:54},pressed&&{opacity:.69}]}>
          <View style={{flex:1,gap:3}}>
            <T raw kind="label">{dates} · {groupLabel(people,zh)}</T>
            <T raw kind="card">{rangeCny(estimate.total)}{estimate.preliminary?(zh?' 暂估小计':' subtotal'):(zh?' 预估':' est.')}</T>
            <Converted total={estimate.total}/>
          </View>
          <View style={{alignItems:'center',justifyContent:'center',borderRadius:20,backgroundColor:palette.tint,width:40,height:40}}><Icon name="filters"/></View>
        </Pressable>
      </Panel>}
      <View style={[wide&&{flex:1,minWidth:0},{gap:13}]}>
        <SegmentedControl options={tabs} value={tab} onChange={key=>onChange({...state,tab:key})}/>
        {tab==='Days'&&<>
          {overview}
          {bases.map((base,i)=><View key={base.first} style={{gap:12}}>
            {i>0&&<Pressable accessibilityRole="button" style={[common.row,{gap:8,marginLeft:12,minHeight:44}]} onPress={()=>onChange({...state,tab:'Transit'})}>
              <Icon name="train" size={17}/><T kind="label" style={{flex:1}}>{cities[legs[i-1]!.from].name} → {cities[base.city].name} · {legs[i-1]!.estimate}</T>
              <Icon name="chevron" size={16}/>
            </Pressable>}
            <DayBlock {...{base,trip,catalog,onCity,onPlace}}/>
          </View>)}
        </>}
        {tab==='Transit'&&<>
          <CityTransit city={trip.preferences.arrival} openUrl={openUrl}/>
          {legs.map((leg,i)=><TransferCard key={i} {...{leg,openUrl,onCopy}} date={bases[i+1]!.checkIn}/>)}
          {legs.length>0&&<T raw kind="small">{zh?'以上为列车时间参考，未含住宿地往返车站、安检和过关。':'Allow extra time to reach the station, clear security and cross borders where relevant.'}</T>}
        </>}
        {tab==='Stays'&&<>
          <T raw kind="card">{nightLabel(estimate.nights,zh)} · {rangeCny(estimate.hotel)}{zh?' 住宿预留':' for lodging'}</T>
          {bases.map(base=><StayBlock key={base.first} {...{base,trip,openUrl}} rooms={estimate.rooms}/>)}
          {bases.at(-1)?.nights===0&&<T raw kind="small">{zh?'最后一天离开，不计住宿。':'The final day is a departure. No extra night is included.'}</T>}
        </>}
        {tab==='Prepare'&&<PreparePreview {...{trip,catalog,openUrl}}/>}
        <Button icon="calendar" mode="soft" style={{alignSelf:'stretch'}} onPress={onPlan}>Customize in planner</Button>
      </View>
    </View>
    {options&&<Sheet title={zh?'日期与预算':'Dates & budget'} onClose={()=>edit(false)}>
      {settings}
      <CostSummary estimate={estimate} expanded/>
      <Button style={{alignSelf:'stretch'}} onPress={()=>edit(false)}>Done</Button>
    </Sheet>}
  </View>;
}
