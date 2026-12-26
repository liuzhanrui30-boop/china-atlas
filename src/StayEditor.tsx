import {sightTitle} from './sightTitle';
import {tripRange} from './dateText';
import {View} from 'react-native';
import {cities,type Place} from './catalog';
import {DiscoverPhoto} from './DiscoverPhoto';
import {estimateTrip,rangeCny} from './estimate';
import {useLanguage,useTranslate} from './language';
import {cityStops} from './draftStops';
import {staysFor} from './overnights';
import {adjustStay,buildTrip,type Preferences} from './planner';
import {connectionCaution} from './routeGuide';
import {nightLabel} from './CostSummary';
import {Button,common,IconButton,palette,Panel,Sheet,T} from './ui';

export function StayEditor({form,catalog,pins,change,onClose}:{
  form:Preferences;catalog:Place[];pins:string[];change:(form:Preferences)=>void;onClose:()=>void;
}){
  const t=useTranslate(),lang=useLanguage(),zh=lang==='zh';
  const draft=buildTrip(form,catalog,pins);
  const estimate=estimateTrip(draft,catalog);
  const warning=connectionCaution(draft,zh);
  const missing=pins.filter(id=>!draft.days.some(d=>d.stops.includes(id)));
  const bases=staysFor(draft.days),bookings=cityStops(draft,lang);
  return <Sheet title={zh?'每站住几晚':'Nights by city'} onClose={onClose}>
    <View accessibilityLiveRegion="polite" style={{gap:4}}>
      <T raw kind="heading">{form.days}{zh?' 天 · ':' days · '}{nightLabel(form.days-1,zh)}</T>
      <T raw style={{fontWeight:'500',color:palette.ink}}>{tripRange(form.start,draft.days.at(-1)!.date,lang)} · {rangeCny(estimate.total,zh)}{estimate.preliminary?(zh?' 小计':' subtotal'):''}</T>
      <T raw kind="small">{zh?'加减一晚会改变离开日期。想保持总天数，可先在一城加一晚，再从另一城减一晚。':'Adding a night moves your departure. To keep the same dates, add a night here and remove one elsewhere.'}</T>
    </View>
    {warning&&<T raw style={{color:palette.warning}}>{warning}</T>}
    <Panel style={{gap:12}}>
      {bases.map(({first,city,nights,checkIn,checkOut},index)=>{
        const more=adjustStay(form,index,1,pins,catalog),less=adjustStay(form,index,-1,pins,catalog);
        const parts=bookings.filter(s=>s.nights&&s.first>=first&&s.first<=bases[index]!.last);
        const name=t(cities[city].name)+(index&&city===form.arrival?(zh?' · 返回':' · Return'):'');
        return <View key={first} style={{gap:8}}>
          {index>0&&<View style={common.rule}/>}
          <View style={[common.row,{gap:12}]}>
            <DiscoverPhoto cover={{city}} style={{width:44,height:44,borderRadius:10}}/>
            <View style={{flex:1,gap:1}}>
              <T raw kind="card">{name}</T>
              <T raw kind="small">{tripRange(checkIn,nights?checkOut:checkIn,lang)}</T>
            </View>
          </View>
          {parts.some(s=>!s.city)&&<T raw kind="small">{parts.map(s=>s.name+' · '+nightLabel(s.nights,zh)).join(' → ')}</T>}
          <View style={[common.row,{backgroundColor:palette.canvas,borderRadius:22,paddingHorizontal:2,minHeight:48}]}>
            <IconButton name="minus" label={(zh?'减少一晚 · ':'One fewer night in ')+name} round disabled={!less} onPress={()=>less&&change(less)}/>
            <T raw kind="card" style={{flex:1,textAlign:'center'}}>{nightLabel(nights,zh)}</T>
            <IconButton name="plus" label={(zh?'增加一晚 · ':'One more night in ')+name} round disabled={!more} onPress={()=>more&&change(more)}/>
          </View>
        </View>;
      })}
    </Panel>
    {!!missing.length&&<T raw style={{color:palette.warning}}>{zh?'以下必去景点未排入，试试在当地增加一晚。':'Try an extra night for '}{missing.map(id=>t(sightTitle(catalog.find(p=>p.id===id)?.name??id))).join(' · ')}</T>}
    <T raw kind="small">{zh?'已为抵达、换城和离境保留必要时间，达到最短停留时将无法继续减少。':'Minimum stays protect arrival, transfer and departure time. The minus button stops at that limit.'}</T>
    <Button style={{alignSelf:'stretch'}} onPress={onClose}>Done</Button>
  </Sheet>;
}
