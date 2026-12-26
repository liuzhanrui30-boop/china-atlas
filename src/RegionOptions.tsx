import {regionalClosure} from './regionAccess';
import {MoneyDisplay} from './MoneyDisplay';
import {useState} from 'react';
import {View} from 'react-native';
import {groupLabel,nightLabel,Stepper} from './CostSummary';
import {tripRange} from './dates';
import {useLanguage,useTranslate} from './language';
import {budgets,chinaDate,formatDate} from './planner';
import {money,regionEstimate} from './regionBudget';
import {StopArt} from './StopArt';
import {baseName,defaultRegionPlan,fewerMoves,regionalDays,regionalGuide,routeBases,suggestStart,visitIssues,visitName,type RegionalPreferences} from './regionPlan';
import {TravelDates} from './TravelDates';
import {Button,common,IconButton,Panel,SegmentedControl,Sheet,T,palette,radius} from './ui';

type Props={plan:RegionalPreferences;onApply:(next:RegionalPreferences)=>void;onClose:()=>void};
export function regionalDuration(length:number,zh:boolean){
  return length+(zh?' 天':length===1?' day':' days')+' · '+nightLabel(length-1,zh);
}

export function RegionCost({plan}:{plan:RegionalPreferences}){
  const zh=useLanguage()==='zh';
  const estimate=regionEstimate(plan);
  const {currency,breakdown,rooms,requiresQuote,total,perPerson}=estimate;
  return <View style={{gap:12}}>
    <View style={common.wrap}>
      <T kind="card">{requiresQuote?'Daily costs only':'Estimated total'}</T>
      <T kind="small" raw>{groupLabel(plan.people,zh)} · {rooms}{zh?' 间房':rooms===1?' room':' rooms'}</T>
    </View>
    <T raw kind="heading">{money(currency,total,zh)}</T>
    {plan.people>1&&<T raw kind="small">{money(currency,perPerson,zh)}{zh?' / 人':' per traveller'}</T>}
    <MoneyDisplay currency={currency} total={total} days={requiresQuote?undefined:regionalDays(plan).length} people={plan.people}/>
    <View style={common.rule}/>
    {breakdown.map(row=><View key={row.name} style={[common.wrap,{justifyContent:'space-between',gap:4}]}>
      <T kind="small">{row.name}</T>
      <T raw style={{fontSize:15,lineHeight:19,fontWeight:'600',fontVariant:['tabular-nums']}}>{money(currency,row.band,zh)}</T>
    </View>)}
    <T raw kind="small">{zh?'按每房最多两名成人估算。含食宿、游玩和区内交通，不含抵达、离开该地区的交通、签证、保险和购物。节假日请另查价格。':
      'Assumes up to two adults per room. Includes stays, meals, visits and travel within the region. Excludes travel here and back, visas, insurance and shopping. Check holiday prices.'}</T>
    {requiresQuote&&<T raw kind="small" style={{color:palette.warning}}>{zh?'不含旅行社服务及许可相关费用，请先询价，避免重复计算已含项目。':'Ask the tour operator for a quote. Services and permits are excluded. Check what the package already covers.'}</T>}
  </View>;
}

export function RegionWarnings({plan,onChange}:{plan:RegionalPreferences;onChange:(next:RegionalPreferences)=>void}){
  const lang=useLanguage(),zh=lang==='zh';
  const issues=visitIssues(plan);
  const [show, setShow] = useState(false);
  if(!issues.length)return null;
  const start=suggestStart(plan);
  const {stops}=regionalGuide(plan.id);
  return <View accessibilityRole="alert" style={{backgroundColor:palette.warningPale,padding:12,gap:8,borderRadius:16}}>
    <Button mode="plain" icon="alert" onPress={() => setShow(!show)}>{issues.some(issue => issue.season)
      ? zh ? '核对开放季节' : 'Check seasonal dates'
      : zh ? '可能闭馆，查看日期' : 'Possible closure · Check dates'}</Button>
    {show && <Sheet title={zh ? '开放日期' : 'Opening dates'} onClose={() => setShow(false)}>
    {issues.map(s=><T key={s.index} kind="small" raw style={{color:palette.warning}}>
      {formatDate(s.date,true,lang)} · {visitName(stops[s.index]!,lang)}{regionalClosure(stops[s.index]!.key,s.date)?
        (zh?' 暂停开放，请更换景点。':' is closed. Choose another stop.'):s.season?
        (zh?' 可能不在冬季开放期，先查当季公告。':' may be outside the winter season. Verify the opening notice.'):
        (zh?' 可能遇到常规闭馆日，节假日安排或有调整。':' may be closed on this weekday. Holiday hours can differ.')}
    </T>)}
    {start&&start>=chinaDate()&&<Button icon="calendar" mode="outline" onPress={()=>{setShow(false);onChange({...plan,start})}}>
      {(zh?'改为从 ':'Start on ')+formatDate(start,false,lang)+(zh?' 开始':'')}
    </Button>}
    {issues.some(s=>s.season)&&plan.order.length>1&&<Button mode="outline" onPress={()=>{setShow(false);onChange({
      ...plan,order:plan.order.filter(i=>i!==1),extra:plan.extra.filter(i=>i!==1)})}}>Skip the ice park</Button>}
    </Sheet>}
  </View>;
}

export function RegionSettings({plan,onApply,onClose}:Props){
  const lang=useLanguage(),zh=lang==='zh';
  const [draft,change]=useState(plan);
  const days=regionalDays(draft);
  const edge={Auto:'smart','Both days':'both',Neither:'none'} as const;
  return <Sheet title="Dates & budget" onClose={onClose}
    footer={<Button icon="check" disabled={days.length>30} style={{minHeight:48}} onPress={()=>onApply(draft)}>Apply changes</Button>}>
    {days.length>30&&<T>Choose a trip of 1 to 30 days.</T>}
    <Panel>
      <TravelDates start={draft.start} days={days.length} onChange={start=>change({...draft,start})}/>
      <T raw kind="label">{tripRange(draft.start,days.at(-1)!.date,lang)} · {regionalDuration(days.length,zh)}</T>
      <Stepper value={draft.people} onChange={people=>change({...draft,people})}/>
      <SegmentedControl options={budgets} value={draft.budget} onChange={budget=>change({...draft,budget})}/>
      <T kind="card">Keep travel days free</T>
      <SegmentedControl options={['Auto','Both days','Neither'] as const}
        value={draft.edges==='smart'?'Auto':draft.edges==='both'?'Both days':'Neither'}
        onChange={key=>change({...draft,edges:edge[key]})}/>
      <T raw kind="small">{draft.edges==='smart'?(zh?'遇到早出发、晚归或远途游览，自动预留抵达或离开日。':'Allow an arrival or departure day for early starts, late finishes and long outings.'):
        draft.edges==='both'?(zh?'抵达和离开各预留一天。':'Keep both arrival and departure clear.'):
        draft.id==='xz'?(zh?'首日仍留在拉萨休息。':'The first day in Lhasa stays free.'):
        (zh?'默认第一天起床时已到当地，最后一天结束后再离开。':'Start in the region that morning and leave after your final activity.')}</T>
    </Panel>
    <RegionWarnings plan={draft} onChange={change}/>

    <Panel><RegionCost plan={draft}/></Panel>
  </Sheet>;
}

export function RegionStops({plan,onApply,onClose}:Props){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const [draft,change]=useState(plan);
  const {stops,data}=regionalGuide(draft.id);
  const days=regionalDays(draft);
  const selected=draft.order;
  const quicker=fewerMoves(draft);
  const setOrder=(order:number[])=>change({...draft,order,extra:draft.extra.filter(i=>order.includes(i))});
  function earlier(i:number) {
    const order=selected.slice();
    const n=order.indexOf(i);
    if(n>0){order.splice(n,1);order.splice(n-1,0,i);setOrder(order);}
  }
  return <Sheet title="Edit stops" detail={regionalDuration(days.length,zh)+' · '+tripRange(draft.start,days.at(-1)!.date,lang)} onClose={onClose} footer={<>
      <Button icon="check" disabled={days.length>30} style={{minHeight:48}} onPress={()=>onApply(draft)}>Apply changes</Button>
  </>}>
    {days.length>30&&<T>Choose a trip of 1 to 30 days.</T>}
    <Panel style={{gap:8}}>
      <T raw kind="small">{routeBases(days).map(i=>baseName(data.bases[i]!,lang)).join(' → ')}</T>
      {[...selected,...stops.map((_,i)=>i).filter(i=>!selected.includes(i))].map((i,k)=>{
        const on=selected.includes(i),spot=stops[i]!,name=visitName(spot,lang);
        if(!on&&regionalDays({...draft,order:[...selected,i]}).some(d=>d.picks.includes(i)&&regionalClosure(spot.key,d.date)))return null;
        return <View key={i} style={[common.row,{gap:8,borderTopWidth:k===0?0:1,borderTopColor:palette.separator,paddingTop:8}]}>
          <StopArt stop={spot.key} style={{width:40,height:47,borderRadius:radius.small,opacity:on?1:.58}}/>
          <View style={{flex:1,gap:1}}>
            <T raw kind="label">{on?(k+1)+' · ':''}{baseName(data.bases[spot.base]!,lang)}</T>
            <T raw style={{color:palette.ink,fontSize:15,lineHeight:20,fontWeight:'500'}}>{name}</T>
          </View>
          {on&&k>0&&<IconButton name="up" round label={t('Move earlier')+' · '+name} onPress={()=>earlier(i)}/>}
          <IconButton name={on?'minus':'plus'} round disabled={on&&selected.length===1} label={t(on?'Remove stop':'Add stop')+' · '+name}
            onPress={()=>setOrder(on?selected.filter(n=>n!==i):[...selected,i])}/>
        </View>;
      })}
    </Panel>
    {quicker&&<Button icon="train" mode="soft" onPress={()=>change(quicker)}>Group stops to reduce transfers</Button>}
    <SegmentedControl options={['Pair nearby stops','One per day'] as const}
      value={draft.relaxed?'One per day':'Pair nearby stops'}
      onChange={key=>change({...draft,relaxed:key==='One per day'})}/>
    <T raw kind="small">{zh?'相邻的短途景点可以排在同一天，换城单独留时间。点击某天可多留一天自由活动。':
      'Short visits nearby can share a day. Hotel moves get their own time. Tap a day in the itinerary to add a free day.'}</T>
    <RegionWarnings plan={draft} onChange={change}/>
    <Button mode="plain" icon="reset" onPress={()=>change({...draft,relaxed:false,extra:[],order:defaultRegionPlan(draft.id,draft.start).order})}>
      Recommended order
    </Button>
  </Sheet>;
}
