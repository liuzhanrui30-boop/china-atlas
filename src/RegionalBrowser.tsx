import {sightTitle} from './sightTitle';
import {useMoney} from './moneyStore';
import {conversion,Converted,MoneyDisplay} from './MoneyDisplay';
import {useMemo,useState} from 'react';
import {Pressable,TextInput,useWindowDimensions,View} from 'react-native';
import {groupLabel,Stepper} from './CostSummary';
import {useLanguage,useTranslate} from './language';
import {budgets,formatDate} from './planner';
import {TravelDates} from './TravelDates';
import {money,regionEstimate} from './regionBudget';
import {StopArt} from './StopArt';
import {compareRegions} from './regionChoices';
import {regionalDuration} from './RegionOptions';
import {CitySearchHint} from './CitySearchHint';
import {cityLookup} from './prefectures';
import {ranked} from './searchWords';
import {baseName,regionScore,planForSearch,regionalDays,regionalGuide,regionalIds,regionalStays,routeBases,visitIssues,visitName,type RegionId,type RegionalPreferences} from './regionPlan';
import {regionalSlug} from './travelLibrary';
import {Button,Chip,common,depth,Icon,IconButton,palette,Panel,PhotoShade,radius,SegmentedControl,Sheet,T} from './ui';

export type RegionFilter={people?:number;budget?:RegionalPreferences['budget'];search:string;days:number;oneBase:boolean;starred:boolean;take:number;pair:RegionalPreferences[]};
export const initialRegionFilter:RegionFilter={search:'',days:0,oneBase:false,starred:false,take:6,pair:[]};
export function regionOptions(search:string){
  return ranked(regionalIds,id=>regionScore(id,search)).map(hit=>hit.item);
}
type Open=(id:RegionId,preview?:RegionalPreferences)=>void;
type Props={filter:RegionFilter;change:(filter:RegionFilter)=>void;onOpen:Open;
  saved:string[];onFavorite:(slug:string)=>void;onBack:()=>void;featured:()=>void};

function compareView(p:RegionalPreferences,lang:'zh'|'en'){
  const {data,region,stops}=regionalGuide(p.id);
  const days=regionalDays(p);
  const cost=regionEstimate(p,days);
  const zh=lang==='zh';
  const issues=visitIssues(p,days);
  const stays=regionalStays(days);
  const perDay=cost.perPerson.map(n=>Math.round(n/days.length));
  const checks=issues.map(x=>formatDate(x.date,true,lang)+' · '+visitName(stops[x.index]!,lang));
  return {dates:formatDate(days.at(-1)!.date,false,lang),checks:checks.length?checks.join(' · '):(zh?'仍需核实开放':'Verify opening times'),title:zh?region.chinese:region.name,
    bases:stays.map(s=>baseName(data.bases[s.base]!,lang)+(zh?' '+s.nights+' 晚':' × '+s.nights)).join(' → ')||(zh?'当天往返':'Day trip'),
    perDay:cost.requiresQuote?'—':money(cost.currency,[perDay[0]!,perDay[1]!],zh),
    duration:regionalDuration(days.length,zh),transfers:days.filter(d=>d.kind==='transfer').length,
    sights:p.order.map(i=>visitName(stops[i]!,lang)).join(' · '),tip:zh?data.tipZh:data.tip,
    season:region.bestSeason,price:cost.requiresQuote?(zh?'旅行社询价':'Tour quote needed'):money(cost.currency,cost.total,zh),
    currency:cost.currency,total:cost.requiresQuote?undefined:cost.total,plan:p};
}

function CompareRegions({pair,onOpen,close}:{pair:RegionalPreferences[];onOpen:Open;close:()=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const [budget,choose]=useState(pair[0]!.budget);
  const [people,setPeople]=useState(pair[0]!.people);
  const [start,date]=useState(pair[0]!.start);
  const options=pair.map(p=>compareView({...p,budget,people,start},lang));
  const highlights=compareRegions(options.map(o=>o.plan),options.map(o=>o.title),zh);
  const items=['perDay','dates','bases','sights','checks','season','tip'] as const;
  const labels={perDay:zh?'日均预算 · 每人':'Per person per day',dates:'Last day',checks:'Possible closures',bases:'Overnight bases',sights:'Highlights',season:'Best season',tip:'Before you book'};
  return <Sheet title="Compare routes" onClose={close}>
    <Panel style={{gap:12}}>
      <TravelDates start={start} onChange={date}/>
      <Stepper value={people} onChange={setPeople}/>
      <SegmentedControl options={budgets} value={budget} onChange={choose}/>
      <MoneyDisplay compact currency={options[0]?.currency}/>
    </Panel>
    <View style={{flexDirection:'row',gap:12}}>
      {options.map(({title,plan,duration,price,total,currency})=><View key={plan.id} style={[depth.card,{flex:1,minWidth:0,backgroundColor:palette.paper,borderRadius:22,overflow:'hidden'}]}>
        <View style={{minHeight:125,backgroundColor:palette.night,padding:12,paddingTop:55,justifyContent:'flex-end'}}>
          <StopArt stop={plan.id+plan.order[0]}/>
          <PhotoShade strong id={'choice-'+plan.id}/>
          <T kind="card" raw style={{color:palette.onPhoto,fontSize:20,lineHeight:23}}>{title}</T>
        </View>
        <View style={{flex:1,padding:12,gap:8}}>
          <T raw kind="small">{duration}</T>
          <T raw kind="card" style={{fontSize:15,lineHeight:21,paddingBottom:4}}>{price}</T>
          {total&&<Converted currency={currency} total={total}/>}
          <Button mode="soft" style={{marginTop:'auto',alignSelf:'stretch',paddingHorizontal:4}} onPress={()=>onOpen(plan.id,plan)}>Open route</Button>
        </View>
      </View>)}
    </View>
    <View style={{gap:8}}>
      {highlights.map(line=><View key={line} style={common.row}>
        <Icon name="done" size={17} color={palette.success}/><T raw style={{flex:1,color:palette.ink,fontSize:15,lineHeight:22}}>{line}</T>
      </View>)}
    </View>
    <T kind="small" raw>{groupLabel(people,zh)} · {zh?'预算不含抵达或离开当地的大交通。':'Excludes travel to and from each region.'}
      {options[0]?.currency!==options[1]?.currency&&(zh?' 两地标价币种不同，换算仅供参考。':' Different local currencies. Conversions are estimates.')}</T>
    {items.map(k=><View key={k} style={{gap:8}}>
      <T kind="label">{labels[k]}</T>
      <View style={{flexDirection:'row',gap:12}}>
        {options.map(option=><T raw key={option.title} style={{flex:1,minWidth:0,fontSize:15,lineHeight:21}}>{k==='season'?t(option[k]):option[k]}</T>)}
      </View>
      <View style={common.rule}/>
    </View>)}
  </Sheet>;
}

export function RegionalBrowser({filter,change,onOpen,featured,saved,onFavorite,onBack}:Props){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const {width}=useWindowDimensions();
  const [comparing,show]=useState(false),[filters,toggle]=useState(false);
  const rates=useMoney();
  const {search,days,oneBase,starred,take,pair,people=1,budget='Comfort'}=filter;
  const modify=(patch:Partial<RegionFilter>)=>change({...filter,take:6,...patch});
  const all=useMemo(()=>regionalIds.map(id=>{
    const {plan:base,focus}=planForSearch(id,search);
    const plan={...base,people,budget};
    const list=regionalDays(plan);
    const bases=routeBases(list);
    const cost=regionEstimate(plan,list);
    return {id,plan,length:list.length,bases,cost,focus};
  }),[search,people,budget]);
  const filteredRows=all.filter(row=>(!days||row.length<=days)
    &&(!oneBase||row.bases.length===1)&&(!starred||saved.includes(regionalSlug(row.id))));
  const options=ranked(filteredRows,row=>regionScore(row.id,search)).map(hit=>hit.item);
  function compare(id:RegionId){
    const next=pair.some(p=>p.id===id)?pair.filter(v=>v.id!==id):[...pair.slice(0,1),all.find(x=>x.id===id)!.plan];
    change({...filter,pair:next});
    if(next.length===2)show(true);
  }
  const filtered=!!days||oneBase||starred;
  return <View style={{gap:16}}>
    <View style={common.row}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <T kind="title" style={{flex:1,fontSize:width<370?22:28,lineHeight:34}}>Featured routes</T>
      <IconButton round name="filters" label="Filter routes" selected={filtered} onPress={()=>toggle(true)}/>
    </View>
    <SegmentedControl options={['Featured','By region']} value="By region" onChange={v=>{if(v==='Featured')featured()}}/>
    <View style={[common.row,{backgroundColor:palette.paper,minHeight:46,borderRadius:16,paddingLeft:16,paddingRight:3}]}>
      <Icon name="search" size={19} color={palette.muted}/>
      <TextInput accessibilityLabel={zh?'搜索地区、城市、景点':'Search regions, cities and sights'}
        placeholder={zh?'地区、城市或景点':'Region, city or sight'} placeholderTextColor={palette.muted}
        value={search} onChangeText={search=>modify({search})} autoCorrect={false} maxLength={80} returnKeyType="search"
        style={{flex:1,minHeight:44,fontSize:16,color:palette.ink,minWidth:0}}/>
      {!!search&&<IconButton name="close" label="Clear search" round onPress={()=>modify({search:''})}/>}
    </View>
    {filters&&<Sheet title="Filter routes" onClose={()=>toggle(false)}>
      <Panel style={{gap:12}}>
        <Stepper value={people} onChange={people=>modify({people})}/>
        <SegmentedControl options={budgets} value={budget} onChange={budget=>modify({budget})}/>
      </Panel>
      <T kind="card">Time available</T>
      <View style={common.wrap}>{[0,3,4,5,7].map(n=><Chip key={n} label={n?'≤ '+n+' '+t('days'):t('Any length')} selected={days===n} onPress={()=>modify({days:n})}/>)}</View>
      <View style={common.wrap}>
        <Chip selected={oneBase} label="One base" onPress={()=>modify({oneBase:!oneBase})}/>
        <Chip selected={starred} label="Saved routes" onPress={()=>modify({starred:!starred})}/>
      </View>
      <Button onPress={()=>toggle(false)}>{zh?'查看 '+options.length+' 条路线':'Show '+options.length+' routes'}</Button>
      <Button mode="plain" onPress={()=>modify({days:0,oneBase:false,starred:false})}>Clear filters</Button>
    </Sheet>}
    <View style={[common.wrap,{justifyContent:'space-between',marginVertical:-8}]}>
      <Pressable accessibilityRole="button" onPress={()=>toggle(true)} style={[common.wrap,{minHeight:44,gap:8}]}>
        <T raw kind="small">{zh?options.length+' 条地区路线':options.length+(options.length===1?' regional route':' regional routes')}</T>
        <T raw kind="label">· {groupLabel(people,zh)} · {t(budget)}</T>
        <Icon name="down" size={15}/>
      </Pressable>
      {filtered&&<Button mode="plain" onPress={()=>modify({days:0,oneBase:false,starred:false})}>Clear filters</Button>}
    </View>
    {!!pair.length&&<Panel style={{gap:4}}>
      <T kind="label">{pair.length===1?'Pick a second route to compare':'Your comparison'}</T>
      {pair.map(({id})=><View key={id} style={common.row}>
        <T kind="card" style={{flex:1}}>{regionalGuide(id).region.name}</T>
        <IconButton round name="close" label={t('Remove from comparison')+' '+t(regionalGuide(id).region.name)} onPress={()=>compare(id)}/>
      </View>)}
      {pair.length===2&&<Button onPress={()=>show(true)}>Compare routes</Button>}
    </Panel>}
    <CitySearchHint {...cityLookup(search)} choose={r=>onOpen(r.id)}/>
    {!options.length&&<Panel><T kind="card">No routes match these filters</T>
      <Button onPress={()=>modify({days:0,oneBase:false,starred:false,search:''})}>Clear filters</Button>
      <Button mode="plain" onPress={featured}>Featured routes</Button>
    </Panel>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
      {options.slice(0,take).map(({id,plan,length,bases,cost,focus})=>{
        const {region,data,stops}=regionalGuide(id);
        const slug=regionalSlug(id),bookmarked=saved.includes(slug);
        const title=zh?region.chinese:region.name;
        const subtitle=zh?data.titleZh:data.title;
        const path=focus!==undefined?visitName(stops[focus]!,lang):bases.length===1&&baseName(data.bases[bases[0]!]!,lang)===title?
          plan.order.slice(0,2).map(i=>{const stop=stops[i]!;return sightTitle(zh?stop.chinese:stop.location.label)}).join(' · '):
          bases.map(i=>baseName(data.bases[i]!,lang)).join(' → ');
        const price=regionalDuration(length,zh)+' · '+(cost.requiresQuote?t('Tour quote needed'):money(cost.currency,cost.total,zh));
        const converted=cost.requiresQuote?undefined:conversion(rates,cost.currency,cost.total,zh);
        const caption=[title,subtitle,path,price,converted?.text].filter(Boolean).join(' ');
        const selected=pair.findIndex(p=>p.id===id);
        return <View key={id} style={[depth.card,{width:width>=1040?'32.3%':width>=724?'48.8%':'100%',backgroundColor:palette.paper,
          borderRadius:radius.card,overflow:'hidden',borderWidth:1.5,borderColor:selected<0?'transparent':palette.accent}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={(zh?'查看路线 · ':'View route · ')+caption}
            onPress={()=>onOpen(id,plan)} style={({pressed})=>[{flex:1},pressed&&{opacity:.75}]}>
            <View style={{minHeight:width>=724?198:182,backgroundColor:palette.night,justifyContent:'flex-end',padding:16,paddingTop:55}}>
              <StopArt stop={id+(id==='bj'?2:plan.order.includes(0)?0:plan.order[0])}/>
              <PhotoShade id={'regional-'+id} strong/>
              <T raw kind="heading" style={{color:palette.onPhoto,fontSize:28,lineHeight:34,letterSpacing:-.8}}>{title}</T>
              <T raw style={{color:palette.onPhoto,fontSize:15,lineHeight:21,fontWeight:'500'}}>{subtitle}</T>
            </View>
            <View style={{paddingHorizontal:16,paddingTop:12,gap:4}}>
              <T kind="card" raw>{path}</T>
              <T raw kind="small">{price}</T>
              {!cost.requiresQuote&&<Converted currency={cost.currency} total={cost.total}/>}
            </View>
          </Pressable>
          <View style={{position:'absolute',top:10,right:10}}>
            <IconButton round name="heart" selected={bookmarked} label={t(bookmarked?'Unsave route':'Save route')+' · '+title} onPress={()=>onFavorite(slug)}/>
          </View>
          <View style={[common.row,{paddingHorizontal:16,paddingTop:12,paddingBottom:12,flexWrap:'wrap',justifyContent:'space-between'}]}>
            <Button mode="soft" icon="route" onPress={()=>onOpen(id,plan)}>Open route</Button>
            <Button mode="plain" icon={selected>=0?'check':'switch'} onPress={()=>compare(id)}>
              {selected>=0?'Remove':pair.length?'Compare now':'Compare'}
            </Button>
          </View>
        </View>;
      })}
    </View>
    {options.length>take&&<Button mode="soft" icon="down" onPress={()=>change({...filter,take:take+6})}>More regions</Button>}
    {comparing&&pair.length===2&&<CompareRegions pair={pair.map(p=>({...p,people,budget}))} close={()=>show(false)} onOpen={onOpen}/>}
  </View>;
}
