import {MoneyDisplay} from './MoneyDisplay';
import {useState} from 'react';
import {Pressable, View} from 'react-native';
import {rangeCny,type Band,type TripEstimate} from './estimate';
import {cities} from './catalog';
import {useLanguage,useTranslate} from './language';
import {common,Icon,IconButton,palette,Panel,T} from './ui';

export function groupLabel(people:number,zh:boolean){
  return people+(zh?' 人':people===1?' traveller':' travellers');
}
export function nightLabel(nights:number,zh:boolean){
  return nights===0?(zh?'当天离开':'Day visit'):nights+(zh?' 晚':nights===1?' night':' nights');
}
function roomsLabel(rooms:number,zh:boolean){
  return rooms+(zh?' 间房':rooms===1?' room':' rooms');
}

export function Stepper({value,onChange,label,rooms=false,min=1,max=20}:{
  label?:string;value:number;onChange:(n:number)=>void;rooms?:boolean;min?:number;max?:number;
}){
  const zh=useLanguage()==='zh';
  return <View style={[common.row,{gap:8}]}>
    <T raw kind="card" style={{flex:1}}>{label??(rooms?(zh?'房间':'Rooms'):zh?'人数':'Travellers')}</T>
    <IconButton name="minus" label={label?'− '+label:rooms?'One fewer room':'One fewer traveller'} round disabled={value<=min} onPress={()=>onChange(value-1)}/>
    <T raw kind="card" style={{textAlign:'center',minWidth:24,fontVariant:['tabular-nums']}}>{value}</T>
    <IconButton name="plus" label={label?'+ '+label:rooms?'One more room':'One more traveller'} round disabled={value>=max} onPress={()=>onChange(value+1)}/>
  </View>;
}

export function CostSummary({estimate:e,expanded=false,overrides=[]}:{
  estimate:TripEstimate;expanded?:boolean;overrides?:readonly string[];
}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const [show,display]=useState(expanded);
  const rows:[string,Band,string,string][]=[
    [zh?'住宿':'Lodging',e.hotel,palette.chart1,'lodging'],
    [zh?'打车／包车':'Taxis & cars',e.taxi,palette.chart2,'taxi'],
    [zh?'餐饮':'Meals',e.food,palette.chart3,'food'],
    [zh?'城际交通':'Between cities',e.intercity,palette.chart4,'intercity'],
    [zh?'地铁与公交':'Public transit',e.transit,palette.chart5,'transit'],
    [zh?'门票':'Admission',e.tickets,palette.chart6,'tickets'],
  ];
  if(e.other)rows.push([zh?'其他':'Other',[e.other,e.other],palette.chart7,'other']);
  const basis=[groupLabel(e.people,zh),...(e.nights?[nightLabel(e.nights,zh),roomsLabel(e.rooms,zh)]:[]),t(e.budget)];
  const label=e.preliminary?(zh?'暂估小计':'Partial estimate'):e.people>1?(zh?'全组预算':'Group estimate'):(zh?'全程预算':'Trip estimate');
  return <Panel style={{gap:12}}>
    <Pressable accessibilityRole="button" accessibilityLabel={zh?'费用明细':'Cost breakdown'} accessibilityState={{expanded:show}} aria-expanded={show}
      style={({pressed})=>[{gap:8},pressed&&{opacity:.75}]} onPress={()=>display(!show)}>
      <View style={common.row}>
        <Icon name="wallet" size={17}/><T raw kind="label" style={{flex:1}}>{label} · ¥</T>
        <T raw kind="small">{show?(zh?'收起':'Hide'):(zh?'明细':'Details')}</T><Icon size={16} name={show?'up':'down'}/>
      </View>
      <T raw kind="heading" style={{fontSize:22,lineHeight:31,fontVariant:['tabular-nums']}}>{rangeCny(e.total,zh)}</T>
      {e.people>1&&<T raw kind="card" style={{fontSize:15}}>{rangeCny(e.perPerson,zh)}{zh?' / 人':' per person'}</T>}
      <T raw kind="small">{basis.join(' · ')}</T>
      <View accessible={false} style={{flexDirection:'row',height:8,gap:2,borderRadius:999,overflow:'hidden',marginTop:2}}>
        {rows.filter(([,cost])=>cost[1]>0).map(([label,cost,color])=>
          <View key={label} style={{flex:cost[0]+cost[1],backgroundColor:color}}/>)}
      </View>
    </Pressable>
    <MoneyDisplay total={e.total} days={e.preliminary?undefined:e.nights+1} people={e.people}/>
    {show&&<>
      {rows.map(([name,amount,color,key])=><View key={key} style={{gap:8}}>
        {(key==='lodging'||key==='food')&&<View style={[common.row,{flexWrap:'wrap'}]}>
          <T raw kind="card" style={{flexGrow:1}}>{key==='lodging'?(zh?'共享费用':'Shared'):(zh?'个人费用合计':'Personal costs · group')}</T>
          <T raw kind="card">{rangeCny(key==='lodging'?e.shared:e.personal,zh)}</T>
        </View>}
        {key==='other'&&<View style={common.rule}/>}
        <View style={[common.row,{gap:8,flexWrap:'wrap'}]}>
        <View style={{width:9,height:9,borderRadius:999,backgroundColor:color}}/>
        <T raw style={{flexGrow:1,fontSize:15}}>{name}{overrides.includes(key)?(zh?' · 自填':' · yours'):''}</T>
        <T raw style={{color:palette.ink,fontSize:15,fontWeight:'600',fontVariant:['tabular-nums']}}>{rangeCny(amount,zh)}</T>
      </View></View>)}
      <View style={common.rule}/>
      <T raw kind="small">{zh?
        '住宿按实际间夜计算。市内交通按城市和档次估算，'+Math.round(e.cabShare*100)+'% 按车分摊（每 4 人一辆），其余按人。餐费按城市和天数计算。':
        'Lodging uses room nights. Local rates vary by city and tier. '+Math.round(e.cabShare*100)+'% covers cars (one per four people), the rest is per rider. Meals vary by city and day.'}</T>
      {e.saving>0&&<T raw kind="small">{zh?'合餐仅调低餐费上限，每多一人减 4%，最多减 12%。本组减 '+e.saving+'%。':'Sharing dishes trims the meal ceiling by 4% per extra diner, capped at 12%. Your group saves up to '+e.saving+'%.'}</T>}
      {!!(e.children+e.seniors)&&<T raw kind="small">{zh?
        '儿童 '+e.children+' 人，老人 '+e.seniors+' 人。仅估算下限按儿童和老人门票半价、儿童铁路半价，机票及上限按全价。景区与铁路优惠依年龄、身高和证件而定，以官方购票页为准。':
        e.children+(e.children===1?' child, ':' children, ')+e.seniors+(e.seniors===1?' senior. ':' seniors. ')+'Low estimate assumes half admission for both and half rail fares for children. Flights and upper estimates use full fares. Check age, height and ID rules on official ticket sites.'}</T>}
      {e.foreign.length>0&&<T raw kind="small">{zh?e.foreign.map(id=>cities[id].chinese).join('、')+'部分也按人民币预留，实际以当地货币结算价格为准。':
        'Allowances for '+e.foreign.map(id=>cities[id].name).join(' and ')+' are in yuan. Check actual prices in local currency.'}</T>}
    </>}
    {e.preliminary&&<T raw kind="small" style={{color:palette.warning}}>{zh?'未计入，需另查费用：':'Check prices separately for '}{e.unpriced.map(t).join(' · ')}</T>}
    <T raw kind="small">{zh?'仅作规划参考，非实时报价。国际航班、购物和自填活动需另加。':'Planning range only. Add international flights, shopping and custom activities separately.'}</T>
  </Panel>;
}
