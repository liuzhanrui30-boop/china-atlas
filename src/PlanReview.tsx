import {useMemo, useState} from 'react';
import {Pressable, View} from 'react-native';
import {cities, type Place} from './catalog';
import {CostSummary} from './CostSummary';
import {tripRange} from './dates';
import {estimateTrip,rangeCny} from './estimate';
import {useLanguage, useTranslate} from './language';
import {DateWarnings} from './PlanDates';
import {mealLabel,mobilityLabel} from './PlanOptions';
import {type Answers, type Step} from './planFlow';
import {buildTrip, nextDate, preferencesError, tripRoute, withDuration, type Preferences} from './planner';
import {easierOrder} from './routeOptions';
import {StayEditor} from './StayEditor';
import {Button, common, Icon, palette, Panel, Sheet, T, type IconName} from './ui';

type Props={form:Preferences; catalog:Place[]; pins:string[]};
export function PricePreview({form,catalog,pins}:Props) {
  const zh=useLanguage()==='zh';
  const [costs,show]=useState(false);
  const trip=useMemo(()=>buildTrip(form,catalog,pins),[form,catalog,pins]);
  const estimate=estimateTrip(trip,catalog);
  const stops=trip.days.flatMap(d=>d.stops).length, legs=trip.days.filter(d=>d.rail).length;
  const stats=zh ? stops+' 处景点 · '+legs+' 次换城' :
    stops+(stops===1?' sight':' sights')+' · '+legs+(legs===1?' intercity leg':' intercity legs');
  const price=rangeCny(estimate.total,zh)+(estimate.preliminary ? zh?' 小计':' subtotal' : zh?' 预估':' est.');
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={stats+' · '+price}
      style={[common.wrap,{minHeight:52,justifyContent:'space-between'}]} onPress={()=>show(true)}>
      <T raw kind="small">{stats}</T>
      <View style={[common.row,{gap:4}]}><Icon name="wallet" size={16}/><T raw kind="label">{price}</T><Icon name="chevron" size={15}/></View>
    </Pressable>
    {costs && <Sheet title="Trip budget" onClose={()=>show(false)}><CostSummary expanded estimate={estimate}/></Sheet>}
  </>;
}

type ReviewProps = Props & {
  answers:Answers; today:string; editing:boolean; route:boolean; edit:(step:Step)=>void; change:(a:Answers)=>void;
  fit:ReturnType<typeof import('./planner').resolvePins>;
};
export function PlanReview({form:f,answers:a,today,catalog,pins,fit,editing,route,edit,change}:ReviewProps) {
  const lang=useLanguage(), zh=lang==='zh', t=useTranslate();
  const [nights,show]=useState(false);
  const [order,showOrder]=useState(false);
  const valid=!preferencesError(f);
  const alternate=useMemo(()=>easierOrder(f),[f]);
  const name=(id:Preferences['arrival'])=>zh?cities[id].chinese:cities[id].name;
  const byName=(id:string)=>t(catalog.find(p=>p.id===id)?.name??id);
  const assumed=zh?'（默认）':' (default)';
  const people=f.people??1, children=f.childAges??[], seniors=f.seniors??0;
  const adults=people-children.length-seniors;
  const party=[
    adults && (zh?adults+' 位成人':adults+(adults===1?' adult':' adults'))+(a.people===undefined?assumed:''),
    children.length && (zh?children.length+' 名儿童':children.length+(children.length===1?' child':' children'))+
      ' ('+children.map(v=>v===null?'–':v).join(', ')+')',
    seniors && (zh?seniors+' 位年长旅客':seniors+(seniors===1?' older traveller':' older travellers')),
    f.mobility && mobilityLabel(f.mobility,zh),
  ].filter(Boolean).join(' · ');
  const timing=f.startTime ?? ((f.pace==='Relaxed'?'10:00':'09:00')+assumed);
  const tastes=[f.interests.length?f.interests.map(t).join(' · '):zh?'兴趣不限':'Any interests',
    t(f.pace)+(a.pace?'':assumed),timing,...(f.foodNeeds??[]).map(n=>mealLabel(n,zh))].join(' · ');
  const automatic=!a.arrival && !a.departure && !a.arrivalPoint && !a.departurePoint && !a.arrivalTime && !a.departureTime;
  const endpoints=automatic ? (f.arrival===f.departure ? name(f.arrival) : name(f.arrival)+' → '+name(f.departure))+assumed : [
    [name(f.arrival)+(a.arrival?'':assumed),f.arrivalPoint,f.arrivalTime].filter(Boolean).join(' '),
    [name(f.departure)+(a.departure?'':assumed),f.departurePoint,f.departureTime].filter(Boolean).join(' '),
  ].join(' → ');
  const rates=!a.hotel && !a.budget ? (zh?'酒店与预算 ':'Hotel and budget · ')+t(f.budget)+assumed :
    [(zh?'酒店 ':'Hotel ')+t(f.hotel??f.budget)+(a.hotel?'':assumed),
      (zh?'预算 ':'Budget ')+t(f.budget)+(a.budget?'':assumed)].join(' · ');
  const logistics=rates+' · '+endpoints;
  const dates=(f.flexible?zh?'暂定 · ':'Tentative · ':'')+tripRange(f.start,nextDate(f.start,f.days-1),lang)+
    ' · '+f.days+(zh?' 天':f.days===1?' day':' days');
  const rows: [Step,IconName,string,string][]=[
    [1,'pin',zh?'城市':'Cities',tripRoute(f).map(name).join(' → ')],
    [2,'calendar',zh?'日期':'Dates',dates],
    [3,'people',zh?'同行人员':'Travellers',party],
    [4,'time',zh?'每日安排':'Daily preferences',tastes],
    [5,'bed',zh?'住宿与交通':'Stay and travel',logistics],
    [6,'heart',zh?'必去景点':'Must-see places',pins.length?pins.map(byName).join(' · '):zh?'自动安排景点':'Choose sights automatically'],
  ];
  const apply=(p:Preferences)=>change({...a,days:p.days,start:p.start,flexible:p.flexible,month:p.month,allocation:p.allocation});
  return <View style={{gap:8}}>
    <Panel style={{gap:0,paddingVertical:0}}>
      {rows.filter(([step])=>!route || step===2 || step===3).map(([step,icon,title,detail],index)=>
        <Pressable accessibilityRole="button" accessibilityLabel={zh?'编辑'+title:'Edit '+title.toLowerCase()} accessibilityHint={detail}
          key={step} onPress={()=>edit(step)} style={({pressed})=>[common.row,{minHeight:68,paddingVertical:12},
            index>0&&{borderTopWidth:1,borderColor:palette.separator},pressed&&{opacity:.65}]}>
          <Icon name={icon}/>
          <View style={{flex:1,gap:2}}><T raw kind="card">{title}</T><T raw kind="small" numberOfLines={step===6?3:undefined}>{detail}</T></View>
          <T raw kind="label">{zh?'编辑':'Edit'}</T>
        </Pressable>)}
    </Panel>
    <DateWarnings form={f} {...{today,editing}} change={apply}/>
    {!!fit.missing.length && <View style={common.stack} accessibilityLiveRegion="polite">
      <T raw style={{color:palette.warning}}>{zh?'无法安排以下景点，请调整日期或取消选择。':'Change dates or remove these stops.'} {fit.missing.map(byName).join(', ')}</T>
      {fit.move && <Button mode="soft" onPress={()=>apply(fit.move!.plan)}>
        {zh?'从'+name(fit.move.from)+'移一晚到'+name(fit.move.to):'Move one night from '+name(fit.move.from)+' to '+name(fit.move.to)}
      </Button>}
      {fit.suggestion && <Button mode="soft" onPress={()=>apply(withDuration(f,fit.suggestion!))}>
        {zh?'调整为 '+fit.suggestion+' 天':'Use '+fit.suggestion+' days'}
      </Button>}
    </View>}
    {!route && valid && f.cities.length>1 && <View style={common.wrap}>
      <Button mode="plain" icon="bed" onPress={()=>show(true)}>{zh?'每站住几晚':'Nights by city'}</Button>
      {alternate && <Button mode="plain" icon="route" onPress={()=>showOrder(true)}>
        {alternate.fewerLong?'Fewer long connections':'A smoother city order'}
      </Button>}
    </View>}
    {valid && nights && <StayEditor form={f} {...{catalog,pins}} change={apply} onClose={()=>show(false)}/>}
    {order && alternate && <Sheet title={alternate.fewerLong?'Fewer long connections':'A smoother city order'} onClose={()=>showOrder(false)}>
      <T raw>{alternate.route.map(name).join(' → ')}</T>
      <T kind="small">Based on estimated connections. Check actual services first.</T>
      <Button onPress={()=>{change({...a,cities:alternate.cities,allocation:undefined});showOrder(false)}}>Use this order</Button>
    </Sheet>}
    {valid && !fit.missing.length && <PricePreview form={f} {...{catalog,pins}}/>}
  </View>;
}
