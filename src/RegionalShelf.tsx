import {Pressable,View} from 'react-native';
import {Postcard,ProgressDial} from './Postcard';
import {tripRange} from './dates';
import {useLanguage} from './language';
import {useChinaDate} from './useChinaDate';
import {images} from './regionMedia';
import {baseName,dayLabel,regionalDays,regionalGuide,routeBases,type RegionId} from './regionPlan';
import type {RegionRecord} from './regionStore';
import {regionalTasks} from './regionTasks';
import {Button,common,GroupedList,Icon,ListRow,Panel,T} from './ui';

export function RegionalShelf({record,onOpen,kit=false}:{
  record:RegionRecord;onOpen:(id:RegionId,prep?:boolean,today?:boolean)=>void;kit?:boolean;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const today=useChinaDate();
  const {plan,done}=record;
  const {region,data}=regionalGuide(plan.id);
  const days=regionalDays(plan),end=days.at(-1)!.date;
  const name=zh?region.chinese:region.name;
  const pending=regionalTasks(plan,lang);
  const checked=pending.filter(t=>done.includes(t.id)).length;
  const label=checked+' / '+pending.length;
  const index=days.findIndex(d=>d.date===today);
  const active=index>=0?days[index]:undefined;
  const summary=active?dayLabel(regionalGuide(plan.id),active,lang):undefined;
  const next=pending.find(t=>!done.includes(t.id));
  const wait=Math.round((Date.parse(plan.start)-Date.parse(today))/86400000);
  const when=active?(zh?'第 '+(index+1)+' 天 · 共 '+days.length+' 天':'Day '+(index+1)+' of '+days.length)
      :wait>0?(zh?'还有 '+wait+' 天':wait===1?'Tomorrow':wait+' days to go'):(zh?'已结束':'Past trip');
  const bases=routeBases(days).map(i=>baseName(data.bases[i]!,lang)).join(' → ');
  const dates=tripRange(plan.start,end,lang);
  const photo=images[plan.id+(active?.picks[0]??plan.order[0])]!.source;
  if(kit&&end<today)return null;
  if(kit)return <GroupedList><ListRow icon="checklist" title={(zh?'出发准备 · ':'Before you go · ')+name}
    subtitle={dates+' · '+label} onPress={()=>onOpen(plan.id,true)}/></GroupedList>;
  return <Panel style={{padding:0,overflow:'hidden',borderRadius:28,gap:0}}>
      <Postcard id="savedPostcard" source={photo} kicker={when} icon={summary?'locate':'calendar'}
        title={name} subtitle={[dates,bases!==name?bases:''].filter(Boolean).join('  ·  ')}
        label={name+' · '+dates+' · '+bases} onPress={()=>onOpen(plan.id)}/>
      <View style={{paddingHorizontal:18,paddingVertical:16,gap:14}}>
        {summary?<View style={common.row}>
          <Icon name="navigate" size={22}/><View style={{flex:1,gap:2}}>
            <T kind="label" raw>{zh?'今天 · 中国时间':'Today in China'}</T>
            <T raw kind="card">{summary}</T>
          </View>
        </View>:end>=today&&<Pressable accessibilityRole="button" onPress={()=>onOpen(plan.id,true)}
          style={({pressed})=>[common.row,{minHeight:48,gap:13},pressed&&{opacity:.68}]}>
          <ProgressDial count={checked} total={pending.length} size={44}/>
          <View style={{flex:1,gap:3}}>
            <T raw kind="label">{(zh?'行前准备 ':'Prepare ')+label}</T>
            <T raw kind="card" style={{fontSize:16,lineHeight:21}}>{next?.name??(zh?'已完成出发清单':'Checklist complete')}</T>
          </View>
          <Icon name="chevron" size={17}/>
        </Pressable>}
        {summary?<Button style={{alignSelf:'stretch',minHeight:48}} icon="calendar" onPress={()=>onOpen(plan.id,false,true)}>{zh?'打开今日安排':'Open today’s plan'}</Button>:
          <Button style={{alignSelf:'stretch',minHeight:48}} icon="trip" onPress={()=>onOpen(plan.id)}>Open trip</Button>}
      </View>
    </Panel>;
}
