import {travelLabel} from './outingPlan';
import {areaCaption,areaPoint,outingPins} from './outingMap';
import {sightTitle} from './sightTitle';
import {useRef,useState,type ComponentRef} from 'react';
import {Pressable,ScrollView,useWindowDimensions,View} from 'react-native';
import {AtlasMap} from './AtlasMap';
import {cities,type CityId,type Place} from './catalog';
import {nightLabel} from './CostSummary';
import {estimateTrip} from './estimate';
import {StayBlock,TransferCard} from './JourneySteps';
import {useLanguage,useTranslate} from './language';
import {Navigate} from './Navigate';
import {staysAt,hotelStays} from './overnights';
import {formatDayTitle,type Trip} from './planner';
import {SightArt} from './SightArt';
import {normalize} from './sightNames';
import {destination} from './visit';
import {Button,common,Icon,IconButton,palette,Panel,T} from './ui';

type Props={trip:Trip;catalog:Place[];compact:boolean;current:number;
  onCity:(id:string)=>void;onRegion:(id:string)=>void;onPlace:(place:Place)=>void;
  openUrl:(url:string)=>void;onCopy:(value:string)=>void;onDay:(i:number)=>void;onShow:(en:string,zh:string)=>void};
export function JourneyMap({trip,catalog,compact,onCity,onRegion,onPlace,onDay,current,openUrl,onCopy,onShow}:Props){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate(),{width,height}=useWindowDimensions();
  const [index,setIndex]=useState(current);
  const [overview,setOverview]=useState(false);
  const [areasOnly,setAreasOnly]=useState(false);
  const [focusRequest,focus]=useState<{city?:CityId}>();
  const [direction,navigate]=useState<{address:string;from?:string}>();
  const day=trip.days[index]!;
  const {city}=day;
  const journey=travelLabel(trip.days,index,zh);
  const strip=useRef<ComponentRef<typeof ScrollView>>(null);
  const bases=hotelStays(trip);
  const block=bases.findIndex(b=>b.first<=index&&b.last>=index);
  const base=bases[block]!;
  const after=bases[block+1];
  const next=after&&trip.days[after.first];
  const visits=day.stops.flatMap(id=>catalog.filter(p=>p.id===id));
  const regions=trip.days.flatMap(d=>d.stops.flatMap(id=>areaPoint(id)?catalog.filter(p=>p.id===id):[]));
  const shown=areasOnly?regions:visits;
  const pins=outingPins(shown,zh);
  const showPins=pins.length>0&&!overview;
  const stay=staysAt(trip,index);
  const move=(i:number)=>{
    setIndex(i);
    setOverview(false);
    setAreasOnly(false);
    const next=trip.days[i]!;
    focus(next.stops.some(id=>catalog.find(p=>p.id===id)?.outing)?{}:{city:next.city});
    strip.current?.scrollTo({x:Math.max(0,78*i-Math.min(400,width*.38)),animated:false});
  };
  const select=(key:string)=>{
    const match=bases.find(item=>item.city===key||normalize(cities[item.city].name)===normalize(key));
    if(!match){onCity(key);return;}
    move(match.city===city?index:match.first);
  };
  const rooms=estimateTrip(trip,catalog).rooms;
  return <View style={{gap:12}}>
    <AtlasMap {...{compact,trip,onRegion,focusRequest}} onCity={select} highlightCity={city}
      stops={showPins?pins:undefined} onStop={rank=>onPlace(shown[rank-1]!)}
      height={compact?Math.max(244,Math.min(368,height*.37)):365}/>
    <View style={[common.row,{gap:8,marginTop:-6}]}>
      <T raw kind="small" style={{flex:1}}>{showPins?
        (zh?'景点位置示意 · 点标记查看攻略':'Approximate locations · Tap a pin for the guide'):
        (zh?'路线示意图 · 点站点切换城市':'City order only · Tap a stop to switch city')}</T>
      {pins.length?<Button mode="plain" icon="pin" onPress={()=>{setAreasOnly(false);setOverview(!overview);focus({})}}>
        {showPins?(zh?'查看城市路线':'City order'):(zh?'查看当天景点':'Show visits')}
      </Button>:<Button mode="plain" icon="pin" onPress={()=>focus({city})}>{zh?'定位当天':'Focus day'}</Button>}
    </View>
    {!!regions.length&&<Button mode="plain" icon="pin" onPress={()=>{setAreasOnly(!areasOnly);setOverview(false);focus({})}}>
      {areasOnly?(zh?'查看当天地图':'Show day map'):(zh?'景区概览':'Area overview')}
    </Button>}
    {showPins&&pins.some(p=>p.approximate)&&<View>
      {shown.filter(p=>areaPoint(p.id)).map(p=><T raw key={p.id} kind="small">{t(p.name)+' · '+areaCaption(p.id,zh)}</T>)}
      <Button mode="plain" onPress={()=>openUrl('https://www.openstreetmap.org/copyright')}>
        {zh?'© OpenStreetMap 贡献者 · ODbL':'© OpenStreetMap contributors · ODbL'}
      </Button>
    </View>}
    <ScrollView horizontal ref={strip} showsHorizontalScrollIndicator={false}
      onLayout={()=>strip.current?.scrollTo({x:Math.max(0,78*index-Math.min(400,width*.38)),animated:false})}
      contentContainerStyle={{gap:8}}>
      {trip.days.map((d,i)=><Pressable key={d.date} accessibilityRole="button" aria-pressed={index===i}
        accessibilityLabel={formatDayTitle(i,d.date,lang)+' · '+(travelLabel(trip.days,i,zh)??t(cities[d.city].name))}
        style={{width:72,paddingVertical:8,minHeight:59,borderRadius:16,gap:3,alignItems:'center',justifyContent:'center',
          backgroundColor:index===i?palette.accentFill:palette.paper}} onPress={()=>move(i)}>
        <View style={[common.row,{gap:4}]}>
          {d.rail&&<Icon name="train" size={13} color={index===i?palette.onPhoto:palette.accent}/>}
          <T raw kind="label" style={{color:index===i?palette.onPhoto:palette.accent,fontSize:13}}>{zh?'第 '+(i+1)+' 天':'Day '+(i+1)}</T>
        </View>
        <T kind="small" numberOfLines={1} style={{fontWeight:'500',color:index===i?palette.onPhoto:palette.ink,fontSize:12}}>{travelLabel(trip.days,i,zh)??cities[d.city].name}</T>
      </Pressable>)}
    </ScrollView>
    <Panel style={{gap:12}}>
      <Pressable accessibilityRole="button" onPress={()=>onCity(city)} style={common.row}>
        <View style={{flex:1,gap:3}}>
          <T raw kind="label">{formatDayTitle(index,day.date,lang)} · {nightLabel(base.nights,zh)}</T>
          <T kind="heading">{journey??cities[city].name}</T>
        </View>
        <T raw kind="label">{zh?'城市指南':'City guide'}</T><Icon name="chevron" size={17}/>
      </Pressable>
      {visits.map((place,i)=>{
        const prev=visits[i-1],address=destination(place.id,place.address);
        return <View key={place.id} style={{gap:8}}>
          <View style={common.rule}/>
          <View style={[common.row,{gap:8}]}>
            <Pressable accessibilityRole="button" style={[common.row,{flex:1,minHeight:62}]} onPress={()=>onPlace(place)}>
              <SightArt place={place}/>
              <View style={{flex:1,gap:3}}>
                <T kind="card" style={{fontSize:16}}>{sightTitle(place.name)}</T>
                <T raw kind="small" numberOfLines={2}>{address}</T>
              </View>
            </Pressable>
            <IconButton name="navigate" round label={(zh?'导航至':'Navigate to ')+t(sightTitle(place.name))}
              onPress={()=>navigate({address,from:prev?destination(prev.id,prev.address):undefined})}/>
          </View>
        </View>;
      })}
      {!areasOnly&&!pins.length&&visits.some(p=>p.outing)&&<T raw>{zh?'地图仅显示行程基地，尚无核实的景点坐标。请按中文名查找并确认交通。':'The map shows the planning base. Search by the Chinese name and confirm transport. The entrance has no verified pin yet.'}</T>}
      {visits.filter(p=>p.outing?.pointName).map(p=><T key={p.id}>{p.note}</T>)}
      {!visits.length&&<T raw>{journey||day.rail?(zh?'换城当天给交通和入住留出时间。':'Leave room for the journey and check-in.'):(zh?'今天没有固定景点，可从城市指南里挑选。':'No fixed visits today. Open the city guide for ideas.')}</T>}
      <View style={common.wrap}>
        <Button mode="soft" icon="calendar" onPress={()=>onDay(index)}>{zh?'查看当天':'Open day'}</Button>
        {visits[0]&&<Button icon="message" mode="plain" onPress={()=>onShow(visits[0]!.name,'请带我去 '+destination(visits[0]!.id,visits[0]!.address)+'，谢谢！')}>Show to driver</Button>}
        {stay&&<Button icon="bed" mode="plain" onPress={()=>navigate({address:stay})}>{zh?'回酒店':'To hotel'}</Button>}
      </View>
    </Panel>
    {day.rail?<TransferCard leg={day.rail} date={day.date} {...{openUrl,onCopy}}/>:
      next?.rail&&<TransferCard compact leg={next.rail} date={next.date} {...{openUrl,onCopy}}/>}
    {base.nights>0&&<StayBlock short key={base.first} {...{base,trip,openUrl,rooms}}/>}
    {!!direction&&<Navigate {...direction} openUrl={openUrl} onClose={()=>navigate(undefined)}/>}
  </View>;
}
