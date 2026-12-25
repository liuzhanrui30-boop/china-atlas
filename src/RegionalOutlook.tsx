import {useState} from 'react';
import {View} from 'react-native';
import {DayOutlook} from './DayOutlook';
import {stopForecastId} from './forecastPoints';
import {useLanguage} from './language';
import {formatDate} from './planner';
import {useChinaDate} from './useChinaDate';
import {indoorChoice,regionalRainOption,type RainOption} from './rainPlans';
import {baseName,regionalGuide,visitName,type RegionalDay,type RegionalPreferences} from './regionPlan';
import {money,regionEstimate} from './regionBudget';
import {Converted} from './MoneyDisplay';
import {Button,common,Icon,palette,Panel,size,T} from './ui';
import type {Booking} from './bookings';

type Props={plan:RegionalPreferences;day:RegionalDay;index:number;done:string[];bookings?:Booking[];
  onApply:(p:RegionalPreferences)=>void;onMap:(address:string)=>void;openUrl:(url:string)=>void};

function reasonFor(why:RainOption['reason'],zh:boolean){
  switch(why){
    case 'protected':return zh?'这一天有预订或已确认的门票，保持原安排。':'A reservation or confirmed visit is protected. Keep your original schedule.';
    case 'tour':return zh?'行程需与当地旅行社核对。':'Review any change with your tour operator.';
    case 'transfer':return zh?'今天包含换城或单程交通，先确认行李和接驳。':'A one-way leg or change of base is involved. Confirm your transfer and luggage first.';
    case 'structure':return zh?'替换会影响其他天或住宿，保留原安排。':'A swap would affect other days or overnight stays. Your itinerary stays as planned.';
    case 'closed':return zh?'备选日期可能遇到闭馆或季节限制，请先核对。':'The change may clash with a closure or seasonal restriction. Verify before you go.';
    case 'planned':return zh?'这座场馆已排入行程。':'This venue already appears in your itinerary.';
    case 'different':return zh?'这是住处所在区域的额外选择，不会改变行程。':'An extra idea in your base area. Your itinerary stays as planned.';
    default:return '';
  }
}

export function RegionalOutlook({plan,day,index,done,bookings,onApply,openUrl,onMap}:Props){
  const lang=useLanguage(),zh=lang==='zh';
  const today=useChinaDate(),[review,show]=useState(false);
  const {data,stops}=regionalGuide(plan.id);
  const spot=stops[index]!,place=zh?visitName(spot,lang):spot.location.label;
  const id=stopForecastId(spot.key);
  if(!id||day.date<today)return null;
  const fallback=indoorChoice(plan.id,day.base,day.date,lang);
  const option=regionalRainOption(plan,index,done,bookings??[],today);
  const description=reasonFor(option.reason,zh);
  const estimate=option.next&&review?regionEstimate(option.next):undefined;
  const alternative=fallback&&index!==3&&!day.picks.includes(3)?(wet:boolean)=><Panel style={{gap:12,backgroundColor:palette.pale,padding:12}}>
    <View style={[common.row,{gap:8}]}>
      <Icon name="landmark" size={17}/><T raw kind="label" style={{flex:1,fontSize:size.note,color:palette.soft}}>
        {wet?(zh?'预计有降水 · ':'Precipitation forecast · '):(zh?'室内备选 · ':'Indoor idea · ')}
        {baseName(data.bases[day.base]!,lang)}
      </T>
    </View>
    <T raw kind="card">{fallback.title}</T>
    <T raw>{fallback.note}</T>
    {!!description&&<T raw kind="small" style={{color:fallback.closed?palette.warning:palette.soft}}>{description}</T>}
    {!zh&&<T selectable raw kind="label" style={{color:palette.soft,fontSize:size.note,lineHeight:20}}>{fallback.pin}</T>}
    <View style={common.wrap}>
      {!fallback.closed&&<Button icon="navigate" mode="soft" onPress={()=>onMap(fallback.pin)}>{zh?'查看位置':'Find place'}</Button>}
      <Button mode="plain" icon="external" onPress={()=>openUrl(fallback.url)}>{zh?'查看资料':'Source'}</Button>
    </View>
    {option.next&&<>
      {review&&estimate&&<>
        <View style={common.rule}/>
        <T raw kind="label" style={{color:palette.soft}}>{formatDate(day.date,true,lang)}</T>
        <T raw>{visitName(spot,lang)}{zh?' 改为 ':' to '}{fallback.title}</T>
        {option.swapDate&&<><T raw kind="label" style={{color:palette.soft}}>{formatDate(option.swapDate,true,lang)}</T>
          <T raw>{fallback.title}{zh?' 改为 ':' to '}{visitName(spot,lang)}</T></>}
        <T raw kind="card">{money(estimate.currency,estimate.total,zh)}</T>
        <Converted total={estimate.total} currency={estimate.currency}/>
        <T raw kind="small">{zh?'以上为改动后全组预算。住宿和换城不变。请先核实门票与开放时间，再保存草稿。':
          'Revised group estimate. Stays and transfers stay fixed. Confirm admission and opening hours before saving.'}</T>
      </>}
      <Button icon={review?'check':'switch'} onPress={()=>review?onApply(option.next!):show(true)}>
        {review?(zh?'应用到草稿':'Apply to draft'):(zh?'预览调整':'Preview change')}
      </Button>
      {review&&<Button mode="plain" onPress={()=>show(false)}>{zh?'保留原安排':'Keep original'}</Button>}
    </>}
    {!option.next&&<T raw kind="small">{zh?'出发前请再次确认开放情况、证件和交通。':'Confirm access, ID requirements and transport before setting out.'}</T>}
  </Panel>:undefined;
  return <DayOutlook key={id} id={id} date={day.date} place={place} point backup={alternative}/>;
}
