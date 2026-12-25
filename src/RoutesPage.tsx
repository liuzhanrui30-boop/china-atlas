import {sightTitle} from './sightTitle';
import {railDuration} from './durationText';
import {numberText} from './numberText';
import {mark,pickPhoto} from './motion';
import {OnPhoto} from './ui';
import {Converted,MoneyDisplay} from './MoneyDisplay';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, StyleSheet, useWindowDimensions, View } from 'react-native';
import { cities, cityIds, type CityId, type Place } from './catalog';
import {DiscoverPhoto} from './DiscoverPhoto';
import { routeSummary } from './compare';
import { useLanguage, useTranslate } from './language';
import {rangeCny} from './estimate';
import {CitySearchHint} from './CitySearchHint';
import {cityLookup} from './prefectures';
import {ranked} from './searchWords';
import {clearFilter,routeScore,type RouteFilter} from './routeFilter';
import {guideCopy,previewRoute,routeId} from './routeGuide';
import { CityChoices } from './CityChoices';
import { budgets, routeCategories, templatePreferences, templates, type RouteTemplate } from './planner';
import { Button, Chip, common, depth, Icon, IconButton, palette, Panel, PhotoShade, radius, SegmentedControl, Sheet, T } from './ui';
import {RegionalBrowser,initialRegionFilter,regionOptions,type RegionFilter} from './RegionalBrowser';
import type {RegionId,RegionalPreferences} from './regionPlan';
import { TravelDates } from './TravelDates';

type SelectRoute = (template: RouteTemplate, start?: string, budget?: typeof budgets[number], people?:number) => void;


const routeColors=[palette.accentFill,palette.tealFill] as const;
function OptionLetter({second}:{second:boolean}){
  return <View style={{width:26,height:26,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:routeColors[second?1:0],borderWidth:1.5,borderColor:palette.onPhoto}}>
    <T kind="label" raw style={{color:palette.onPhoto,fontSize:15}}>{second?'B':'A'}</T>
  </View>;
}

function RouteMeasure({value,other,right}:{value:string|number;other:string|number;right?:boolean}){
  const color=routeColors[right?1:0];
  const bar=typeof value==='number' && typeof other==='number' && value!==other;
  const ratio=bar?Math.round(100*value/Math.max(value,other,1)):0;
  return <View style={{flex:1,gap:4,alignItems:right?'flex-end':'flex-start'}}>
    <T kind="card" style={{fontVariant:['tabular-nums'],fontSize:typeof value==='string'?15:16,lineHeight:20,color:palette.ink}}>{String(value)}</T>
    {bar&&<View aria-hidden style={{backgroundColor:palette.track,width:'91%',height:4,borderRadius:999,overflow:'hidden',alignItems:right?'flex-end':'flex-start'}}>
      <View style={{backgroundColor:color,width:(ratio+'%') as `${number}%`,height:4,borderRadius:999}}/>
    </View>}
  </View>;
}

function Comparison({pair,catalog,onClose,onSelect,start,setStart,dated}: {
  start: string; setStart: (date:string)=>void; dated:boolean;
  pair: RouteTemplate[]; catalog: Place[]; onClose: ()=>void; onSelect: SelectRoute;
}) {
  const t = useTranslate();
  const zh = useLanguage()==='zh';
  const [details, setDetails] = useState(false);
  const [budget, setBudget] = useState<typeof budgets[number]>('Comfort');
  const [people, setPeople] = useState(1);
  const [costs, setCosts] = useState(false);
  const summaries = useMemo(()=>pair.map(item=>routeSummary(item,catalog,start)),[pair,catalog,start]);
  const previews=useMemo(()=>pair.map(item=>previewRoute(item,catalog,{start,budget,people})),[pair,catalog,start,budget,people]);
  const prices=previews.map(p=>p.estimate);
  const rows = [
    ['Trip length', 'days'], ['Travel pace', 'pace'], ['Trips between cities', 'transfers'],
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
      {pair.map((item,index)=><View key={item.name} style={{flex:1,gap:8}}>
        <View>
          <DiscoverPhoto cover={{route:item,scheduled:previews[index]!.cover}} style={{width:'100%',height:86,borderRadius:radius.image}}/>
          <View style={{position:'absolute',top:7,left:7}}><OptionLetter second={index===1}/></View>
        </View>
        <T kind="card" style={{fontSize:16,lineHeight:21}}>{item.name}</T>
        <T raw kind="small">{summaries[index]!.route.map(id=>t(cities[id].name)).join(' → ')}</T>
        <T raw kind="small" style={{color:palette.ink}}>{guideCopy(item,zh).forWhom}</T>
        <Button style={{alignSelf:'stretch',marginTop:'auto',backgroundColor:routeColors[index===1?1:0]}} onPress={()=>onSelect(item,dated ? start : undefined,budget,people)}>
          {index?'Plan B':'Plan A'}
        </Button>
      </View>)}
    </View>
    <Panel style={{gap:8,paddingVertical:8}}>
      <T raw kind="small">{zh?'路线预览设置':'Route preview settings'}</T>
      <TravelDates start={start} onChange={setStart}/>
      {!!tradeoff && <T raw kind="label" style={{textAlign:'center',padding:8,color:tradeoff.startsWith('B')?routeColors[1]:routeColors[0],backgroundColor:tradeoff.startsWith('B')?palette.tealPale:palette.tint,borderRadius:10}}>{tradeoff}</T>}
      {rows.map(([label,key])=>{
        const left=key==='days'?pair[0]!.days:a[key],right=key==='days'?pair[1]!.days:b[key];
        return <View key={key} style={[styles.row,{gap:4}]}>
          <RouteMeasure value={left} other={right}/>
          <T kind="small" style={{flex:1.9,textAlign:'center',color:palette.soft}}>{label}</T>
          <RouteMeasure value={right} other={left} right/>
        </View>;
      })}
    </Panel>
    <Panel style={{gap:12,paddingVertical:12}}>
      <Pressable accessibilityRole="button" aria-expanded={costs} onPress={()=>setCosts(!costs)}
        style={[common.row,{minHeight:44,justifyContent:'space-between'}]}>
        <Icon name="wallet"/><T kind="card" style={{flex:1}}>Estimated local spending</T><Icon name={costs?'up':'down'}/>
      </Pressable>
      {costs && <>
        <SegmentedControl options={budgets} value={budget} onChange={setBudget}/>
        <View style={common.row}>
          <T style={{flex:1}}>Travellers</T>
          <IconButton label="One fewer traveller" name="minus" round disabled={people===1} onPress={()=>setPeople(people-1)}/>
          <T kind="card">{people}</T>
          <IconButton label="One more traveller" name="plus" round disabled={people===20} onPress={()=>setPeople(people+1)}/>
        </View>
      </>}
      <View style={[common.row,{justifyContent:'space-between',alignItems:'flex-start'}]}>
        {pair.map((item,i)=><View key={item.name} style={{flex:1,alignItems:i?'flex-end':'flex-start'}}>
          <T raw kind="label" style={{color:routeColors[i?1:0]}}>{i?'B':'A'}{prices[i]!.preliminary?(zh?' · 小计':' · subtotal'):''}</T>
          <T raw kind="card" style={{fontSize:15}}>{rangeCny(prices[i]!.total,zh)}</T>
          <Converted total={prices[i]!.total}/>
          {people>1&&<T raw kind="small">{rangeCny(prices[i]!.perPerson,zh)}{zh?' / 人':' each'}</T>}
        </View>)}
      </View>
      <MoneyDisplay compact/>
      <T raw kind="small">{t(budget)} · {people} {zh?'人':people===1?'traveller':'travellers'} · {zh?'全程预估（人民币）':'Whole trip in ¥'}</T>
      <T raw kind="small">{zh?'含食宿、市内与城际交通及已知门票，不含国际航班、购物与未标价项目。':'Includes rooms, meals, local travel, trips between cities and known admission. Excludes international flights, shopping and unpriced items.'}</T>
      {costs&&prices.map((price,i)=><View key={i} style={{gap:3}}>
        <T raw kind="label" style={{color:routeColors[i?1:0]}}>{i?'B':'A'}</T>
        <T raw kind="small">{zh?'住宿 ':'Lodging '}{rangeCny(price.hotel,zh)} · {zh?'城际 ':'Intercity '}{rangeCny(price.intercity,zh)}</T>
        <T raw kind="small">{zh?'门票 ':'Tickets '}{rangeCny(price.tickets,zh)} · {zh?'餐饮 ':'Meals '}{rangeCny(price.food,zh)} · {zh?'市内 ':'Local '}{rangeCny(price.local,zh)}</T>
        {!!price.unpriced.length&&<T raw kind="small" style={{color:palette.warning}}>{zh?'未计入 ':'Missing '}{price.unpriced.map(t).join(', ')}</T>}
      </View>)}
    </Panel>
    <Button style={{alignSelf:'stretch'}} mode="outline" onPress={()=>setDetails(!details)}>{details?'Hide route details':'Show stops and transfers'}</Button>
    {details && <View style={{flexDirection:'row',gap:12}}>
      {summaries.map(({legs,visits},index)=><View key={index} style={{flex:1,gap:8}}>
        <T kind="card">{index?'B':'A'}</T>
        {legs.map((leg,position)=><View key={position}>
          <T kind="label">{cities[leg.from].name} → {cities[leg.to].name}</T>
          <T kind="small">{railDuration(leg.estimate,zh)}</T>
        </View>)}
        <T kind="card">Places</T>
        {visits.map(place=><T key={place.id} kind="small">{sightTitle(place.name)}</T>)}
      </View>)}
    </View>}
    <T kind="small">Estimates only. Hours exclude transfers. Changing dates may affect visits and reservations.</T>
  </Sheet>;
}

export type RouteBrowserState={filter:RouteFilter;pair:RouteTemplate[];start:string;dated?:boolean;regional?:boolean;area?:RegionFilter};
const routeCities:readonly CityId[]=cityIds.filter(id=>templates.some(route=>route.cities.includes(id)));

export function RoutesPage({onFind,onBack,onOpenRegion,onSelect,catalog,initialCity,compareTo,onGuide,saved,onFavorite,cache,remember}:{
  onFind:()=>void;onOpenRegion:(id:RegionId,preview?:RegionalPreferences)=>void;
  initialCity?:string; compareTo?:number; catalog:Place[]; compact:boolean; onBack:()=>void; onSelect:SelectRoute;
  onGuide:(template:RouteTemplate,start?:string)=>void;saved:string[];onFavorite:(slug:string)=>void;
  cache?:RouteBrowserState;remember:(state:RouteBrowserState)=>void;
}){
  const {width}=useWindowDimensions();
  const zh=useLanguage()==='zh';
  const t=useTranslate();
  const [filter,update]=useState<RouteFilter>(()=>cache?.filter??{...clearFilter,city:cityIds.find(id=>id===initialCity)});
  const {category,days,city,query,lowTransfer,relaxed,limit}=filter;
  const change=(next:Partial<RouteFilter>)=>update(prev=>({...prev,...next}));
  const [filters,toggleFilters]=useState(false);
  const [pair,setPair]=useState<RouteTemplate[]>(()=>cache?.pair??(compareTo!==undefined&&templates[compareTo]?[templates[compareTo]!]:[]));
  const [comparing,setComparing]=useState(false);
  const [start,setStart]=useState(()=>cache?.start??templatePreferences(templates[0]!).start);
  const [dated,setDated]=useState(!!cache?.dated);
  const chosenDate=dated ? start : undefined;
  const [regional,browse]=useState(cache?.regional??false);
  const [area,modifyArea]=useState<RegionFilter>(()=>cache?.area??initialRegionFilter);
  useEffect(()=>remember({filter,pair,start,dated,regional,area}),[filter,pair,start,dated,remember,area,regional]);
  const choices=useMemo(()=>templates.map(item=>previewRoute(item,catalog,{start})),[catalog,start]);
  const options=ranked(choices,item=>routeScore(item,filter,saved)).map(hit=>hit.item);
  const hasFilter=days>0||!!city||lowTransfer||relaxed||!!limit||filter.saved;
  const filterLabel=[city&&t(cities[city].name),days?'≤ '+days+' '+t('days'):'',limit?'≤ ¥'+numberText(limit,zh):'',
    lowTransfer?t('At most one transfer'):'',relaxed?t('Relaxed'):'',filter.saved?t('Saved routes'):''].filter(Boolean).join(' · ');
  function toggle(item:RouteTemplate) {
    if(pair.includes(item)){setPair(pair.filter(p=>p!==item));return;}
    if(!pair[0]) {setPair([item]);return;}
    setPair([pair[0],item]);
    setComparing(true);
  }
  const reset=()=>update(clearFilter);
  const {guess,provinces}=cityLookup(query);
  const areaResults=query.trim()?regionOptions(query):[];
  const byRegion=()=>{
    const search=query.trim()||(city?cities[city].name:'');
    if(search)modifyArea(prev=>({...prev,search,take:6}));
    browse(true);
  };
  if(regional)return <RegionalBrowser filter={area} change={modifyArea} onOpen={onOpenRegion}
    {...{onBack,saved,onFavorite}} featured={()=>browse(false)}/>;
  return <View style={{gap:16}}>
    <View style={common.row}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <T kind="title" style={{flex:1,fontSize:width<370?22:28,lineHeight:34}}>Featured routes</T>
      <IconButton round name="filters" label="Filter routes" selected={hasFilter} onPress={()=>toggleFilters(true)}/>
    </View>
    <SegmentedControl options={['Featured','By region']} value="Featured" onChange={v=>{if(v==='By region')byRegion()}}/>
    <View style={[common.row,{backgroundColor:palette.paper,minHeight:46,borderRadius:16,paddingLeft:16,paddingRight:3}]}>
      <Icon name="search" size={19} color={palette.muted}/>
      <TextInput accessibilityLabel={zh?'搜索路线和城市':'Search routes and cities'}
        placeholder={zh?'搜索城市或路线':'Search by city or route'} placeholderTextColor={palette.muted}
        value={query} onChangeText={query=>change({query})} autoCorrect={false} maxLength={80} returnKeyType="search"
        style={{flex:1,minHeight:44,fontSize:16,color:palette.ink,minWidth:0}}/>
      {!!query&&<IconButton name="close" label="Clear search" round onPress={()=>change({query:''})}/>}
    </View>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {hasFilter && <Chip selected label={filterLabel+' ×'} onPress={reset}/>}
      {routeCategories.map(label=><Chip key={label} label={label} selected={category===label&&(label!=='All'||!city)}
        onPress={()=>change(label==='All'?{category:label,city:undefined}:{category:label})}/>)}
    </ScrollView>
    {filters && <Sheet title="Filter routes" onClose={()=>toggleFilters(false)}>
      <T kind="card">Trip length</T>
      <View style={common.wrap}>{[0,5,7,10,14].map(value=>
        <Chip key={value} label={value?'≤ '+value+' '+t('days'):'All'} selected={days===value} onPress={()=>change({days:value})}/>)}</View>
      <T raw kind="card">{zh?'偏好':'Travel preferences'}</T>
      <View style={common.wrap}>
        <Chip selected={lowTransfer} label="At most one transfer" onPress={()=>change({lowTransfer:!lowTransfer})}/>
        <Chip selected={relaxed} label="Relaxed" onPress={()=>change({relaxed:!relaxed})}/>
        <Chip selected={filter.saved} label="Saved routes" onPress={()=>change({saved:!filter.saved})}/>
      </View>
      <T raw kind="card">{zh?'每人全程预算上限':'Budget per person'}</T>
      <View style={common.wrap}>{[0,5000,8000,12000,18000].map(value=>
        <Chip key={value} label={value?'≤ ¥'+numberText(value,zh):'All'} selected={limit===value} onPress={()=>change({limit:value})}/>)}</View>
      <T raw kind="small">{zh?'按舒适档单人独住的估算上限筛选。设定上限时排除有缺项的路线。':'Uses the upper estimate for a solo Comfort trip. A cap hides routes with missing prices.'}</T>
      <T kind="card">Include a city</T>
      <CityChoices ids={routeCities} isSelected={id=>city===id} onToggle={id=>change({city:city===id?undefined:id})}/>
      <View style={common.wrap}><Button mode="outline" onPress={reset}>Clear filters</Button>
        <Button onPress={()=>toggleFilters(false)}>{zh?'查看 '+options.length+' 条路线':'Show '+options.length+' routes'}</Button></View>
    </Sheet>}
    {pair.length>0 ? <Panel style={{padding:12,gap:8}}>
      <T kind="label">{pair.length===1?'Pick a second route to compare':'Your comparison'}</T>
      {pair.map((item,i)=><Pressable key={item.name} accessibilityRole="button" accessibilityLabel={t('Remove from comparison')+' '+(i===1?'B ':'A ')+t(item.name)}
        onPress={()=>toggle(item)} style={[common.row,{minHeight:44}]}>
        <OptionLetter second={i===1}/><T kind="card" style={{flex:1,fontSize:16}}>{item.name}</T><Icon name="close" size={18}/>
      </Pressable>)}
      {pair.length===2 && <Button onPress={()=>setComparing(true)} style={{alignSelf:'stretch'}}>Compare routes</Button>}
    </Panel> : <View style={[common.wrap,{justifyContent:'space-between',marginVertical:-8}]}>
      <T raw kind="small">{zh?options.length+' 条路线':options.length+(options.length===1?' route':' routes')}</T>
      <Button icon="route" mode="plain" onPress={onFind}>{zh?'帮我选路线':'Help me choose'}</Button>
    </View>}
    {comparing && <Comparison {...{pair,catalog,onSelect,start,dated}} setStart={date=>{setDated(true);setStart(date)}} onClose={()=>setComparing(false)}/>}
    <CitySearchHint guess={guess&&options.some(item=>item.template.cities.includes(guess.id))?guess:undefined}
      provinces={provinces} choose={r=>onOpenRegion(r.id)}/>
    {!provinces&&areaResults.length>0&&<Button mode="soft" icon="map" onPress={byRegion}>
      {zh?'地区路线 · '+areaResults.length+' 项匹配':areaResults.length+' matching regional '+(areaResults.length===1?'route':'routes')}
    </Button>}
    {!provinces&&!options.length && <Panel>
      <T kind="card">No routes match these filters</T>
      <Button onPress={reset}>Clear filters</Button>
    </Panel>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
      {options.map(({template,estimate,bases,legs,cover})=>{
        const selected=pair.indexOf(template);
        const path=bases.map(b=>t(cities[b.city].name)).join(' → ');
        const badge=template.days+(zh?' 天 · ':' days · ')+t(template.category);
        const caption=[badge,selected===-1?'':selected===1?'B':'A',t(template.name),path].filter(Boolean).join(' ');
        const slug=routeId(template),bookmarked=saved.includes(slug);
        const button=selected!==-1?'Remove from comparison':pair.length?'Compare with A':'Add to comparison';
        return <View key={template.name} {...mark('card','photo-card')} style={[styles.routeCard,{width:width>=1040?'32.3%':width>=724?'48.8%':'100%'},
            selected!==-1&&{borderColor:routeColors[selected===1?1:0]}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={(zh?'查看攻略 · ':'View guide · ')+caption} onPress={event=>{pickPhoto(event);onGuide(template,chosenDate)}}
            style={({pressed})=>[{gap:12},pressed&&{opacity:.79}]}>
            <View style={{minHeight:width>=724?142:120,justifyContent:'space-between',padding:12,gap:20,overflow:'hidden',backgroundColor:palette.photoLoading}}>
              <DiscoverPhoto cover={{route:template,scheduled:cover}}/>
              <PhotoShade strong id={'routeShot'+templates.indexOf(template)}/>
              <View style={[common.row,{justifyContent:'space-between'}]}>
                <View style={[common.row,{gap:8,backgroundColor:palette.glassSolid,borderRadius:16,paddingHorizontal:12,paddingVertical:4}]}>
                  <Icon name="calendar" size={14} color={palette.ink}/>
                  <T raw kind="label" style={{color:palette.ink}}>{badge}</T>
                </View>
                {selected!==-1&&<View style={{marginRight:47}}><OptionLetter second={selected===1}/></View>}
              </View>
              <T kind="heading" style={{color:palette.onPhoto,fontSize:20,lineHeight:26}}>{template.name}</T>
            </View>
            <T raw style={{fontWeight:'500',fontSize:15,lineHeight:21,color:palette.ink,paddingHorizontal:16}}>
              {path}
            </T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={()=>onGuide(template,chosenDate)}
            style={[common.row,{marginHorizontal:16,minHeight:44,gap:4}]}>
            <View style={{flex:1,gap:2,paddingVertical:8}}>
              <T raw kind="label" style={{fontSize:15}}>{rangeCny(estimate.total,zh)}{estimate.preliminary?(zh?' 小计':' subtotal'):(zh?' 预估':' est.')}</T>
              <Converted total={estimate.total}/>
            </View>
            <T raw kind="small">{!legs.length?(zh?'一座城市':'One city'):legs.length+(zh?' 次换城':legs.length===1?' transfer':' transfers')}</T>
            <Icon name="chevron" size={15}/>
          </Pressable>
          <View style={{position:'absolute',top:8,right:8}}><OnPhoto.Provider value>
            <IconButton round name="heart" selected={bookmarked} label={t(bookmarked?'Unsave route':'Save route')+' · '+t(template.name)}
              onPress={()=>onFavorite(slug)}/>
          </OnPhoto.Provider></View>
          <View style={[common.row,{paddingHorizontal:12,paddingVertical:8,marginTop:'auto',justifyContent:'space-between',borderTopWidth:1,borderColor:palette.separator}]}>
            <Pressable accessibilityRole="button" aria-pressed={selected!==-1} onPress={()=>toggle(template)}
              style={({pressed})=>[common.row,{gap:4,flex:1,minHeight:44},pressed&&{opacity:.68}]}>
              <Icon name={selected!==-1?'done':'plus'} size={17}/><T kind="label" style={{flexShrink:1,fontSize:15}}>{button}</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={()=>onSelect(template,chosenDate)}
              style={({pressed})=>[{minHeight:44,justifyContent:'center'},pressed&&{opacity:.72}]}>
              <View style={[common.row,{backgroundColor:palette.tint,gap:4,borderRadius:22,paddingHorizontal:12,minHeight:36}]}>
                <T kind="label" style={{fontSize:15}}>Plan</T><Icon name="right" size={15}/>
              </View>
            </Pressable>
          </View>
        </View>;
      })}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  row:{...common.row,borderTopWidth:1,borderColor:palette.separator,paddingTop:8},
  routeCard:{...depth.card,backgroundColor:palette.paper,borderWidth:1.5,borderColor:'transparent',borderRadius:radius.card,overflow:'hidden'},
});
