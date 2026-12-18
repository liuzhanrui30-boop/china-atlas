import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { cities, cityIds, places, type Place } from './catalog';
import { sightPhoto } from './sightPhotos';
import { cityPhotos } from './cityPhotos';
import { routeSummary } from './compare';
import { useLanguage, useTranslate } from './language';
import { budgets, dailyBudget, routeCategories, templatePreferences, templates, tripRoute, type RouteTemplate } from './planner';
import { Button, Chip, common, depth, Icon, IconButton, palette, Panel, PhotoShade, radius, SegmentedControl, Sheet, T } from './ui';
import { TravelDates } from './TravelDates';

type SelectRoute = (template: RouteTemplate, start?: string, budget?: typeof budgets[number], people?:number) => void;

export function routeCover(template: RouteTemplate) {
  if (template.cover === 'palace') return require('../assets/sights/great-wall.jpg');
  const place = places.find(item => item.id === template.cover);
  return (place && sightPhoto(place)) ?? cityPhotos[template.cities[0]!];
}

const routeColors=['#075FCB','#087975'] as const;
function OptionLetter({second}:{second:boolean}){
  return <View style={{width:26,height:26,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:routeColors[second?1:0],borderWidth:1.5,borderColor:'#fff'}}>
    <T kind="label" raw style={{color:'#fff',fontSize:14}}>{second?'B':'A'}</T>
  </View>;
}

function RouteMeasure({value,other,right}:{value:string|number;other:string|number;right?:boolean}){
  const color=routeColors[right?1:0];
  const bar=typeof value==='number' && typeof other==='number' && value!==other;
  const ratio=bar?Math.round(100*value/Math.max(value,other,1)):0;
  return <View style={{flex:1,gap:4,alignItems:right?'flex-end':'flex-start'}}>
    <T kind="card" style={{fontVariant:['tabular-nums'],fontSize:typeof value==='string'?14:16,lineHeight:20,color:palette.ink}}>{String(value)}</T>
    {bar&&<View aria-hidden style={{backgroundColor:'#E8EDF4',width:'91%',height:4,borderRadius:3,overflow:'hidden',alignItems:right?'flex-end':'flex-start'}}>
      <View style={{backgroundColor:color,width:(ratio+'%') as `${number}%`,height:4,borderRadius:3}}/>
    </View>}
  </View>;
}

function Comparison({pair,catalog,onClose,onSelect,start,setStart}: {
  start: string; setStart: (date:string)=>void;
  pair: RouteTemplate[]; catalog: Place[]; onClose: ()=>void; onSelect: SelectRoute;
}) {
  const t = useTranslate();
  const zh = useLanguage()==='zh';
  const [details, setDetails] = useState(false);
  const [budget, setBudget] = useState<typeof budgets[number]>('Comfort');
  const [people, setPeople] = useState(1);
  const [costs, setCosts] = useState(false);
  const summaries = useMemo(()=>pair.map(item=>routeSummary(item,catalog,start)),[pair,catalog,start]);
  const rows = [
    ['Trip length', 'days'], ['Travel pace', 'pace'], ['Intercity legs', 'transfers'],
    ['Long or uncertain legs', 'longTransfers'], ['Full sightseeing days', 'fullDays'],
    ['Visits to reserve', 'reservations'], ['Sightseeing hours', 'hours'],
  ] as const;
  const a = summaries[0]!, b = summaries[1]!;
  const tradeoff = a.longTransfers !== b.longTransfers ?
    (a.longTransfers < b.longTransfers ? 'A' : 'B')+' · '+t('Fewer long or uncertain transfers') :
    a.reservations !== b.reservations ?
    (a.reservations < b.reservations ? 'A' : 'B')+' · '+t('Fewer reservations to manage') :
    a.fullDays !== b.fullDays ?
    (a.fullDays > b.fullDays ? 'A' : 'B')+' · '+t('More full sightseeing days') : '';
  return <Sheet title="Compare routes" onClose={onClose}>
    <View style={[common.row,{alignItems:'stretch',gap:12}]}>
      {pair.map((item,index)=><View key={item.name} style={{flex:1,gap:7}}>
        <View>
          <Image source={routeCover(item)} style={{width:'100%',height:86,borderRadius:radius.image}}/>
          <View style={{position:'absolute',top:7,left:7}}><OptionLetter second={index===1}/></View>
        </View>
        <T kind="card" style={{fontSize:16,lineHeight:21}}>{item.name}</T>
        <T raw kind="small">{summaries[index]!.route.map(id=>t(cities[id].name)).join(' → ')}</T>
        <Button style={{alignSelf:'stretch',marginTop:'auto',backgroundColor:routeColors[index===1?1:0]}} onPress={()=>onSelect(item,start,budget,people)}>
          {index?'Plan B':'Plan A'}
        </Button>
      </View>)}
    </View>
    <Panel style={{gap:8,paddingVertical:8}}>
      <TravelDates start={start} onChange={setStart}/>
      {!!tradeoff && <T raw kind="label" style={{textAlign:'center',padding:6,color:tradeoff.startsWith('B')?routeColors[1]:routeColors[0],backgroundColor:tradeoff.startsWith('B')?'#E0F5F1':palette.tint,borderRadius:12}}>{tradeoff}</T>}
      {rows.map(([label,key])=>{
        const left=key==='days'?pair[0]!.days:a[key],right=key==='days'?pair[1]!.days:b[key];
        return <View key={key} style={[styles.row,{gap:5}]}>
          <RouteMeasure value={left} other={right}/>
          <T kind="small" style={{flex:1.9,textAlign:'center',color:palette.soft}}>{label}</T>
          <RouteMeasure value={right} other={left} right/>
        </View>;
      })}
    </Panel>
    <Panel style={{gap:10,paddingVertical:10}}>
      <Pressable accessibilityRole="button" aria-expanded={costs} onPress={()=>setCosts(!costs)}
        style={[common.row,{minHeight:44,justifyContent:'space-between'}]}>
        <Icon name="wallet"/><T kind="card" style={{flex:1}}>Estimated local spending</T><Icon name={costs?'up':'down'}/>
      </Pressable>
      {costs && <>
        <SegmentedControl options={budgets} value={budget} onChange={setBudget}/>
        <View style={common.row}>
          <T style={{flex:1}}>Travelers</T>
          <IconButton label="One fewer traveler" name="minus" round disabled={people===1} onPress={()=>setPeople(people-1)}/>
          <T kind="card">{people}</T>
          <IconButton label="One more traveler" name="plus" round disabled={people===20} onPress={()=>setPeople(people+1)}/>
        </View>
      </>}
      <View style={[common.row,{justifyContent:'space-between',alignItems:'flex-start'}]}>
        {pair.map((item,i)=><View key={item.name} style={{flex:1,alignItems:i?'flex-end':'flex-start'}}>
          <T raw kind="label" style={{color:routeColors[i?1:0]}}>{i?'B':'A'}</T><T raw kind="card">{dailyBudget(budget,item.days,people)}</T>
        </View>)}
      </View>
      <T raw kind="small">{t(budget)} · {people} {zh?'人':people===1?'traveler':'travelers'} · {dailyBudget(budget)}{zh?'/人天':' / person / day'}</T>
      <T kind="small">Includes lodging, meals and local transport. Excludes intercity tickets, flights, sights and shopping.</T>
    </Panel>
    <Button style={{alignSelf:'stretch'}} mode="outline" onPress={()=>setDetails(!details)}>{details?'Hide route details':'Show stops and transfers'}</Button>
    {details && <View style={{flexDirection:'row',gap:14}}>
      {summaries.map(({legs,visits},index)=><View key={index} style={{flex:1,gap:9}}>
        <T kind="card">{index?'B':'A'}</T>
        {legs.map((leg,position)=><View key={position}>
          <T kind="label">{cities[leg.from].name} → {cities[leg.to].name}</T>
          <T kind="small">{leg.estimate}</T>
        </View>)}
        <T kind="card">Places</T>
        {visits.map(place=><T key={place.id} kind="small">{place.name}</T>)}
      </View>)}
    </View>}
    <T kind="small">Estimates only. Hours exclude transfers. Changing dates may affect visits and reservations.</T>
  </Sheet>;
}

export function RoutesPage({onBack,onSelect,catalog,initialCity,compareTo}:{
  initialCity?:string; compareTo?:number; catalog:Place[]; compact:boolean; onBack:()=>void; onSelect:SelectRoute;
}){
  const {width}=useWindowDimensions();
  const zh=useLanguage()==='zh';
  const t=useTranslate();
  const [category,setCategory]=useState<typeof routeCategories[number]>('All');
  const [days,maxDays]=useState(0);
  const [filters,toggleFilters]=useState(false);
  const [city,setCity]=useState(cityIds.find(id=>id===initialCity));
  const options=templates.filter(item=>(!city||item.cities.includes(city)) && (!days||item.days<=days) &&
    (category==='All'||item.category===category));
  const [pair,setPair]=useState<RouteTemplate[]>(()=>compareTo!==undefined&&templates[compareTo]?[templates[compareTo]!]:[]);
  const [comparing,setComparing]=useState(false);
  const [start,setStart]=useState(()=>templatePreferences(templates[0]!).start);
  const hasFilter=days>0||!!city;
  function toggle(item:RouteTemplate) {
    if(pair.includes(item)){setPair(pair.filter(p=>p!==item));return;}
    if(!pair[0]) {setPair([item]);return;}
    setPair([pair[0],item]);
    setComparing(true);
  }
  const reset=()=>{setCity(undefined);setCategory('All');maxDays(0);};
  return <View style={{gap:15}}>
    <View style={common.row}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <T kind="title" style={{flex:1,fontSize:width<370?22:28,lineHeight:34}}>Curated routes</T>
      <IconButton round name="filters" label="Filter routes" selected={hasFilter} onPress={()=>toggleFilters(true)}/>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={common.row}>
      {hasFilter && <Chip selected label={(city?t(cities[city].name):'')+(city&&days?' · ':'')+(days?('≤ '+days+' '+t('days')):'')+' ×'} onPress={reset}/>}
      {routeCategories.map(label=><Chip key={label} label={label} selected={category===label} onPress={()=>setCategory(label)}/>)}
    </ScrollView>
    {filters && <Sheet title="Filter routes" onClose={()=>toggleFilters(false)}>
      <T kind="card">Trip length</T>
      <View style={common.wrap}>{[0,5,7,10,14].map(value=>
        <Chip key={value} label={value?'≤ '+value+' '+t('days'):'All'} selected={days===value} onPress={()=>maxDays(value)}/>)}</View>
      <T kind="card">Include a city</T>
      <View style={common.wrap}>
        {cityIds.map(id=><Chip key={id} label={cities[id].name} selected={city===id} onPress={()=>setCity(city===id?undefined:id)}/>)}
      </View>
      <View style={common.wrap}><Button mode="outline" onPress={reset}>Clear filters</Button>
        <Button onPress={()=>toggleFilters(false)}>{zh?'查看 '+options.length+' 条路线':'Show '+options.length+' routes'}</Button></View>
    </Sheet>}
    {pair.length>0 ? <Panel style={{padding:12,gap:7}}>
      <T kind="label">{pair.length===1?'Pick a second route to compare':'Your comparison'}</T>
      {pair.map((item,i)=><Pressable key={item.name} accessibilityRole="button" accessibilityLabel={t('Remove from comparison')+' '+t(item.name)}
        onPress={()=>toggle(item)} style={[common.row,{minHeight:42}]}>
        <OptionLetter second={i===1}/><T kind="card" style={{flex:1,fontSize:16}}>{item.name}</T><Icon name="close" size={18}/>
      </Pressable>)}
      {pair.length===2 && <Button onPress={()=>setComparing(true)} style={{alignSelf:'stretch'}}>Compare routes</Button>}
    </Panel> : <T kind="small">Choose two routes to compare, or open any card to plan.</T>}
    {comparing && <Comparison {...{pair,catalog,onSelect,start,setStart}} onClose={()=>setComparing(false)}/>}
    {!options.length && <Panel>
      <T kind="card">No routes match these filters</T>
      <Button onPress={reset}>Clear filters</Button>
    </Panel>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:14}}>
      {options.map(template=>{
        const selected=pair.indexOf(template);
        const path=tripRoute(templatePreferences(template));
        const button=selected!==-1?'Remove from comparison':pair.length?'Compare with A':'Add to comparison';
        return <View key={template.name} style={[styles.routeCard,{width:width>=1040?'32.3%':width>=724?'48.8%':'100%'},
            selected!==-1&&{borderColor:routeColors[selected===1?1:0]}]}>
          <Pressable accessibilityRole="button" onPress={()=>onSelect(template,start)}
            style={({pressed})=>[{gap:11},pressed&&{opacity:.79}]}>
            <View style={{minHeight:width>=724?142:120,justifyContent:'space-between',padding:14,gap:20,overflow:'hidden',backgroundColor:palette.forest}}>
              <Image source={routeCover(template)} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
              <PhotoShade strong id={'routeShot'+templates.indexOf(template)}/>
              <View style={[common.row,{justifyContent:'space-between'}]}>
                <View style={[common.row,{gap:6,backgroundColor:'rgba(255,255,255,.96)',borderRadius:18,paddingHorizontal:10,paddingVertical:5}]}>
                  <Icon name="calendar" size={14} color={palette.ink}/>
                  <T kind="label" style={{color:palette.ink}}>{template.days} days · {template.category}</T>
                </View>
                {selected!==-1&&<OptionLetter second={selected===1}/>}
              </View>
              <T kind="heading" style={{color:'#FFF',fontSize:21,lineHeight:26}}>{template.name}</T>
            </View>
            <T raw style={{fontWeight:'500',fontSize:15,lineHeight:21,color:palette.ink,paddingHorizontal:15}}>
              {path.map(id=>t(cities[id].name)).join(' → ')}
            </T>
          </Pressable>
          <View style={[common.row,{paddingHorizontal:14,paddingVertical:6,marginTop:'auto',justifyContent:'space-between'}]}>
            <Pressable accessibilityRole="button" aria-pressed={selected!==-1} onPress={()=>toggle(template)}
              style={({pressed})=>[common.row,{gap:5,flex:1,minHeight:44},pressed&&{opacity:.68}]}>
              <Icon name={selected!==-1?'done':'plus'} size={17}/><T kind="label" style={{flexShrink:1,fontSize:14}}>{button}</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={()=>onSelect(template,start)}
              style={({pressed})=>[{minHeight:44,justifyContent:'center'},pressed&&{opacity:.72}]}>
              <View style={[common.row,{backgroundColor:palette.tint,gap:5,borderRadius:19,paddingHorizontal:14,minHeight:36}]}>
                <T kind="label" style={{fontSize:14}}>Plan</T><Icon name="right" size={15}/>
              </View>
            </Pressable>
          </View>
        </View>;
      })}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  row:{...common.row,borderTopWidth:1,borderColor:palette.separator,paddingTop:7},
  routeCard:{...depth.card,backgroundColor:palette.paper,borderWidth:1.5,borderColor:'transparent',borderRadius:radius.card,overflow:'hidden'},
});
