import { useState } from 'react';
import {Platform, TextInput, View } from 'react-native';
import type { Trip } from './planner';
import type { Place } from './catalog';
import { useLanguage, useTranslate } from './language';
import type {SpendingContext} from './spending';
import {SpendingSheet} from './SpendingSheet';
import { Button, Chip, common, Sheet, SegmentedControl, T, palette } from './ui';
import { estimateTrip,partyBreakdown,type ExpenseOverrides } from './estimate';
import { CostSummary,Stepper } from './CostSummary';

type Props={spending?:SpendingContext;trip:Trip;catalog:Place[];onClose:()=>void;onSave:(t:Trip)=>void};
const estimates=['lodging','intercity','tickets'] as const;
type Key=typeof estimates[number];
export function TripBudget({trip,catalog,onClose,onSave,spending}:Props){
  const [actual,changeTab]=useState(false);
  const t=useTranslate(),zh=useLanguage()==='zh';
  const [people,setPeople]=useState(trip.preferences.people??1);
  const [rooms,setRooms]=useState(trip.costs?.rooms);
  const [details,show]=useState(!!(trip.costs?.children||trip.costs?.seniors));
  const [children,setChildren]=useState(trip.costs?.children??0);
  const [seniors,setSeniors]=useState(trip.costs?.seniors??0);
  const initial=(key:Key)=>trip.costs?.[key]||trip.costs?.fixed?.includes(key)?String(trip.costs[key]??0):'';
  const [draft,change]=useState(()=>({lodging:initial('lodging'),intercity:initial('intercity'),
    tickets:initial('tickets'),other:trip.costs?.other?String(trip.costs.other):''}));
  const minRooms=Math.ceil(people/2);
  const fixed=estimates.filter(key=>draft[key]!==''&&(key!=='lodging'||trip.days.length>1));
  const costs:ExpenseOverrides={children,seniors,intercity:Number(draft.intercity),tickets:Number(draft.tickets),other:Number(draft.other),
    lodging:trip.days.length>1?Number(draft.lodging):0,rooms:rooms&&rooms>minRooms?Math.min(people,rooms):undefined,fixed};
  const estimate=estimateTrip(trip,catalog,{costs,people});
  const labels=zh?['估算','实际支出'] as const:['Estimate','Spending'] as const;
  const top=spending&&<><SegmentedControl options={labels} value={actual?labels[1]:labels[0]} onChange={label=>changeTab(label===labels[1])}/>
    {actual&&people!==spending.people&&<T raw kind="small" style={{color:palette.warning}}>
      {zh?'当前按已保存的 '+spending.people+' 人分摊。请先保存新人数。':'Splits use the saved party of '+spending.people+'. Save the new traveler count under Estimate first.'}
    </T>}</>;
  if(spending&&actual)return <SpendingSheet context={spending} onClose={onClose} top={top}/>;
  return <Sheet title="Trip budget" onClose={onClose} footer={<>
      <Button icon="check" style={{alignSelf:'stretch'}} onPress={()=>{
        const childAges = Array.from({length:children},(_,i)=>trip.preferences.childAges?.[i] ?? null);
        const defaults = trip.preferences.defaults?.filter(k => k !== 'party' || people === (trip.preferences.people ?? 1) && !children && !seniors);
        onSave({...trip,preferences:{...trip.preferences,people,childAges,seniors,defaults},costs:children||seniors||costs.rooms||fixed.length||costs.other?costs:undefined});onClose();
      }}>Save budget</Button>
  </>}>
    {top}
    <CostSummary estimate={estimate} overrides={fixed}/>
    <Stepper value={people} onChange={n=>{
      const party=partyBreakdown(n,{children,seniors});
      setPeople(n);setChildren(party.children);setSeniors(party.seniors);
      setRooms(r=>r?Math.min(n,r):undefined);
    }}/>
    <View style={common.wrap}>
      <Chip label={zh?'同行人员与优惠':'Travelers & discounts'} selected={details} onPress={()=>show(!details)}/>
    </View>
    {details&&<>
      <T raw kind="card">{zh?'成人 ':'Adults '}{estimate.adults}</T>
      <Stepper label={zh?'儿童':'Children'} min={0} max={people-seniors} value={children} onChange={setChildren}/>
      <Stepper label={zh?'老人':'Seniors'} min={0} max={people-children} value={seniors} onChange={setSeniors}/>
      <T raw kind="small">{zh?'从总人数中划分。下限假设儿童和老人门票半价、儿童铁路半价。年龄、身高与证件要求以官方购票页为准。':'Included in the traveler count. Low estimate assumes half admission for both and half rail fares for children. Check official age, height and ID rules.'}</T>
    </>}
    {people>1&&estimate.nights>0&&<Stepper rooms value={estimate.rooms} min={minRooms} max={people} onChange={setRooms}/>}
    <View style={common.rule}/>
    <T raw kind="card">{zh?'用实际金额替换估算':'Already have prices?'}</T>
    <T raw kind="small">{zh?'填写全组的人民币总额，留空使用估算。填 0 表示免费。其他支出会额外相加。':'Enter whole yuan for the group. Leave a field blank for the estimate or enter 0 for free. Only the last line is added on top.'}</T>
    {([['lodging','Lodging'],['intercity','Intercity transport'],['tickets','Admission tickets'],['other','Flights and other costs']] as const).map(([field,label])=>
      field==='lodging'&&!estimate.nights?null:<View style={common.row} key={field}>
        <T style={{flex:1}}>{label}</T>
        <TextInput style={[common.input,{width:114,textAlign:'right',fontSize:16}]} keyboardType="number-pad"
          placeholderTextColor={palette.muted} placeholder={field==='other'?'+ ¥ 0':zh?'自动':'Auto'}
          accessibilityLabel={t(label)} value={draft[field]} maxLength={7}
          onChangeText={value=>{if(/^\d{0,7}$/.test(value))change({...draft,[field]:value})}}/>
      </View>)}
    <T raw kind="small">{Platform.OS==='android'?(zh?'自填金额按全组固定，调整人数后请核对。金额、房间数和优惠人数可随行程备份，不随行程分享。':'Your amounts stay fixed when the group changes. Android may back up prices, room counts and discount counts. Shared itineraries exclude them.'):
      zh?'自填金额按全组固定，调整人数后请核对。金额、房间数和优惠人数仅存本机，不随行程分享。':'Your amounts stay fixed when the group changes. Prices, room counts and discount counts stay on this device and are excluded from shared itineraries.'}</T>

  </Sheet>
}
