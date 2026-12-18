import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { dailyBudget, type Trip } from './planner';
import { useLanguage, useTranslate } from './language';
import { Button, common, IconButton, Panel, Sheet, T, palette } from './ui';

type Props={trip:Trip;onClose:()=>void;onSave:(t:Trip)=>void};
const blank={intercity:0,tickets:0,other:0};
export function TripBudget({trip,onClose,onSave}:Props){
  const t=useTranslate(),zh=useLanguage()==='zh';
  const {budget,days}=trip.preferences;
  const [people,setPeople]=useState(trip.preferences.people??1);
  const [costs,setCosts]=useState(trip.costs??blank);
  const extra=costs.intercity+costs.tickets+costs.other;
  return <Sheet title="Trip budget" onClose={onClose}>
    <Panel style={{backgroundColor:palette.forest,gap:8}}>
      <T raw kind="small" style={{color:'#C8DBFF'}}>{zh?'全组参考 · 人民币':'Group estimate · CNY'}</T>
      <T raw kind="heading" style={{color:'#fff',fontSize:25,lineHeight:31}}>{dailyBudget(budget,days,people,extra)}</T>
      <T raw style={{color:'#fff'}}>{t(budget)+' · '+days+(zh?' 天 · ':days===1?' day · ':' days · ')+people+(zh?' 人':people===1?' traveler':' travelers')}</T>
    </Panel>
    <View style={common.row}>
      <T kind="card" style={{flex:1}}>Travelers</T>
      <IconButton name="minus" label="One fewer traveler" round disabled={people<=1} onPress={()=>setPeople(people-1)}/>
      <T raw kind="card">{people}</T>
      <IconButton name="plus" label="One more traveler" round disabled={people>=20} onPress={()=>setPeople(people+1)}/>
    </View>
    <T raw>{zh?'按每人每天 '+dailyBudget(budget)+' 估算住宿、餐饮和当地交通。实际费用取决于目的地和房间安排。':'Lodging, meals and local transport use '+dailyBudget(budget)+' per person per day. Costs vary by city and room sharing.'}</T>
    <T kind="card">Add group costs</T>
    <T raw kind="small">{zh?'填写全组额外费用，单位为人民币元。留空的项目不计入总额。':'Enter whole yuan for the entire group. Blank fields are excluded from the estimate.'}</T>
    {([['intercity','Intercity transport'],['tickets','Admission tickets'],['other','Flights and other costs']] as const).map(([field,label])=>
      <View style={common.row} key={field}>
        <T style={{flex:1}}>{label}</T>
        <TextInput style={[common.input,{width:118,textAlign:'right',fontSize:16}]} keyboardType="number-pad" placeholder="¥ 0"
          accessibilityLabel={t(label)} value={costs[field]?String(costs[field]):''} maxLength={7}
          onChangeText={value=>{if(/^\d{0,7}$/.test(value))setCosts({...costs,[field]:Number(value)})}}/>
      </View>)}
    <T raw kind="small">{zh?'这只是估算。额外费用保存在本机，不随路线分享。':'Planning estimate only. Added costs stay on this device and are excluded from shared itineraries.'}</T>
    <Button icon="check" style={{alignSelf:'stretch'}} onPress={()=>{
      onSave({...trip,preferences:{...trip.preferences,people},costs:extra?costs:undefined});onClose();
    }}>Save budget</Button>
  </Sheet>
}
