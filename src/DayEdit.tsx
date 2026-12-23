import {useState} from 'react';
import {Image,Pressable,StyleSheet,View} from 'react-native';
import {availableStopsForDay,replacements,type Trip} from './planner';
import type {Place} from './catalog';
import {reviseDay,type PlanSpec} from './agent';
import {useLanguage,useTranslate} from './language';
import {sightPhoto} from './sightPhotos';
import {Button,common,Icon,palette,Panel,T} from './ui';

type PlanProps={trip:Trip;catalog:Place[]};
export function visitLength(minutes:number,zh:boolean){
  const h=Math.floor(minutes/60),m=minutes%60;
  return [h?h+(zh?' 小时':' hr'):'',m?m+(zh?' 分钟':' min'):''].filter(Boolean).join(' ');
}

function SightChange({trip,draft,catalog,index,onChange}:PlanProps&{draft:PlanSpec;index:number;onChange:Edit}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const [choose,set]=useState<string>();
  const [error,fail]=useState(false);
  const ids=trip.days[index]!.stops;
  const extras=availableStopsForDay(trip,index,catalog).filter(s=>s.fits&&!s.closed);
  const list=!choose?[]:choose==='new'?extras:replacements(trip,index,choose,catalog);
  const label=(id:string)=>t(catalog.find(c=>c.id===id)!.name);
  const swap=(from?:string,to?:string)=>{
    const stops=ids.flatMap(id=>id!==from?[id]:to?[to]:[]);
    if(!from&&to)stops.push(to);
    try{
      const plan=reviseDay(draft,{day:index+1,stops},catalog);
      const message=from?(to?label(from)+' → '+label(to):(zh?'已移除':'Removed ')+label(from)):
        (zh?'已添加':'Added ')+label(to!);
      onChange(plan,(zh?'第 '+(index+1)+' 天':'Day '+(index+1))+' · '+message);
      set(undefined);fail(false);
    }catch{fail(true)}
  };
  if(!ids.length&&!extras.length)return <T raw kind="small">{zh?'这一天没有其他合适的景点，建议为转场和休息留出时间。':
    'No other stops fit this day. Keep some time for travel and rest.'}</T>;
  return <View style={{gap:8}}>
    <T raw kind="card">{zh?'调整景点':'Edit sights'}</T>
    {choose?<View style={{gap:4}}>
      <T raw kind="small">{choose==='new'?(zh?'选择要去的景点':'Choose another sight'):
        (zh?'替换':'Replace ')+label(choose)}</T>
      {list.map(place=>{
        const src=sightPhoto(place);
        return <Pressable accessibilityRole="button" key={place.id} accessibilityLabel={(zh?'选择':'Choose ')+t(place.name)}
          onPress={()=>swap(choose==='new'?undefined:choose,place.id)} style={({pressed})=>[common.row,styles.dayRow,{backgroundColor:pressed?palette.tint:palette.pale}]}>
          {src&&<Image source={src} style={styles.thumb}/>}
          <View style={{flex:1,gap:2}}>
            <T kind="label" style={{color:palette.ink,fontSize:15,lineHeight:19}}>{place.name}</T>
            <T raw kind="small">{visitLength(place.minutes,zh)} · {t(place.zone)}</T>
            {!!place.reservation&&<T raw kind="small" style={{color:palette.warning}}>{zh?'核对预约':'Check booking'}</T>}
          </View>
          <Icon name={choose==='new'?'plus':'switch'} size={17}/>
        </Pressable>;
      })}
      {!list.length&&<T raw kind="small">{zh?'没有其他能排进这一天的景点。':'No replacements fit the day.'}</T>}
      {choose!=='new'&&<Button mode="outline" icon="minus" onPress={()=>swap(choose)}>{zh?'移除这个景点':'Remove this sight'}</Button>}
      <Button mode="plain" onPress={()=>{set(undefined);fail(false)}}>Cancel</Button>
    </View>:<>
      {ids.map(id=>{
        const pinned=draft.mustSee.includes(id);
        return <Pressable key={id} accessibilityRole="button" disabled={pinned} accessibilityState={{disabled:pinned}}
          accessibilityLabel={(pinned?(zh?'必去':'Must-see '):(zh?'替换或移除':'Replace or remove '))+label(id)}
          onPress={()=>set(id)} style={[common.row,{minHeight:48}]}>
          <T raw style={{flex:1,color:palette.ink,fontSize:15}}>{label(id)}</T>
          {pinned?<Icon name="lock" color={palette.muted} size={16}/>:<Icon name="switch" size={18}/>}
        </Pressable>;
      })}
      {!!extras.length&&<Button mode="soft" icon="plus" onPress={()=>set('new')}>{zh?'加入景点':'Add a sight'}</Button>}
    </>}
    {error&&<T raw kind="small" style={{color:palette.warning}}>{zh?'时间冲突，请尝试更早出发。':'Timing conflict. Try an earlier start.'}</T>}
  </View>;
}

export type Edit=(next:PlanSpec,message:string)=>void;
export function QuickEdit({trip,draft,index,catalog,onChange,onAsk}:PlanProps&{draft:PlanSpec;index:number;onChange:Edit;onAsk:()=>void}){
  const zh=useLanguage()==='zh';
  const [show,set]=useState(false);
  const [issue,warn]=useState('');
  const day=index+1;
  const stops=trip.days[index]!.stops;
  const edit=(startTime?:string)=>{
    try{
      const rule=startTime?{day,startTime}:{day,stops:[],note:zh?'自由活动。':'Free time.'};
      const next=reviseDay(draft,rule,catalog);
      onChange(next,startTime?(zh?'第 '+day+' 天改为 '+startTime+' 开始。':'Day '+day+' now starts at '+startTime+'.'):
        (zh?'已留出第 '+day+' 天，不改变交通。':'I left day '+day+' free of sights. Transfers stay in place.'));
      set(false);warn('');
    }catch{
      warn(zh?'这会影响必去景点或超过当天可用时间。请换个时间或单独调整景点。':'A required sight or time limit prevents this change. Try another start or edit individual sights.');
    }
  };
  return <View style={{gap:8}}>
    <Button mode="soft" style={{alignSelf:'stretch'}} icon="filters" onPress={()=>{set(!show);warn('')}}>{zh?'修改这一天':'Change this day'}</Button>
    {show&&<Panel>
      {!!stops.length&&<><T raw kind="card">{zh?'首个景点的建议时间':'First visit starts at'}</T>
      <View style={common.wrap}>
        {['08:00','09:30','11:00','14:00'].map(time=><Button mode="soft" key={time} onPress={()=>edit(time)}>{time}</Button>)}
      </View></>}
      <SightChange {...{trip,draft,index,catalog,onChange}}/>
      <T raw kind="small">{zh?'只调整这一天的游览建议，不会变更真实预订。':'Only this day changes. Check opening hours. Reservations stay as booked.'}</T>
      {issue&&<T raw style={{color:palette.warning}}>{issue}</T>}
      {!!stops.length&&!stops.some(id=>draft.mustSee.includes(id))&&<Button mode="outline" icon="time" onPress={()=>edit()}>{zh?'这一天不排景点':'Keep the day free'}</Button>}
      <Button mode="plain" icon="spark" onPress={onAsk}>{zh?'告诉助手如何调整':'Describe a change'}</Button>
    </Panel>}
  </View>;
}


const styles=StyleSheet.create({
  dayRow:{borderRadius:16,gap:8,paddingHorizontal:8,paddingVertical:12},
  thumb:{width:43,height:47,borderRadius:10},
});
