import {useState} from 'react';
import {Image,Pressable,View} from 'react-native';
import {tripRange} from './dates';
import {useLanguage} from './language';
import {chinaDate} from './planner';
import {images} from './regionMedia';
import {baseName,regionalDays,regionalGuide,routeBases,type RegionId} from './regionPlan';
import type {RegionRecord} from './regionStore';
import {regionalTasks} from './regionTasks';
import {Button,common,GroupedList,Icon,ListRow,Panel,T} from './ui';

export function RegionalShelf({records,onOpen,compact=false,kit=false}:{
  records:RegionRecord[];onOpen:(id:RegionId,prep?:boolean)=>void;compact?:boolean;kit?:boolean;
}){
  const [more,expand]=useState(false);
  const lang=useLanguage(),zh=lang==='zh';
  const today=chinaDate();
  if(!records.length)return null;
  const sorted=records.map(({plan,done,updated})=>{
    const {region,data}=regionalGuide(plan.id);
    const days=regionalDays(plan),end=days.at(-1)!.date;
    const name=zh?region.chinese:region.name;
    const pending=regionalTasks(plan,lang);
    const label=done.length+' / '+pending.length;
    const bases=routeBases(days).map(i=>baseName(data.bases[i]!,lang)).join(' → ');
    return {plan,updated,end,name,bases,label,dates:tripRange(plan.start,end,lang),
      priority:end<today?2:plan.start<=today?0:1,photo:images[plan.id+plan.order[0]]!.source};
  }).sort((a,b)=>a.priority-b.priority||(a.priority===1?a.plan.start.localeCompare(b.plan.start):0)||b.updated-a.updated);
  const first=sorted[0]!;
  if(kit&&first.priority===2)return null;
  if(kit)return <GroupedList><ListRow icon="checklist" title={(zh?'出发准备 · ':'Before you go · ')+first.name}
    subtitle={first.dates+' · '+first.label} onPress={()=>onOpen(first.plan.id,true)}/></GroupedList>;
  const rest=sorted.slice(1);
  return <View style={common.stack}>
    {compact?<GroupedList>
      <ListRow title={(zh?'地区行程 · ':'Regional trip · ')+first.name} subtitle={first.dates+' · '+first.label}
        leading={<Image source={first.photo} style={{width:49,height:49,borderRadius:14}}/>} onPress={()=>onOpen(first.plan.id)}/>
    </GroupedList>:<Panel style={{gap:12}}>
      <Pressable accessibilityRole="button" onPress={()=>onOpen(first.plan.id)} style={common.row}>
        <Image source={first.photo} style={{width:70,height:79,borderRadius:15}}/>
        <View style={{flex:1,gap:3}}>
          <T raw kind="label">{first.dates}</T>
          <T raw kind="heading">{first.name}</T>
          <T kind="small" raw>{first.bases}</T>
        </View>
        <Icon name="chevron"/>
      </Pressable>
      <View style={common.rule}/>
      <View style={[common.wrap,{justifyContent:'space-between'}]}>
        <Button mode="plain" icon="checklist" onPress={()=>onOpen(first.plan.id,true)}>{(zh?'行前准备 ':'Prepare ')+first.label}</Button>
        <Button icon="trip" onPress={()=>onOpen(first.plan.id)}>Open trip</Button>
      </View>
    </Panel>}
    {rest.length>0&&<Button mode="plain" icon={more?'up':'down'} onPress={()=>expand(!more)}>
      {more?(zh?'收起地区行程':'Show less'):(zh?'其他地区行程 · ':'More regional trips · ')+rest.length}
    </Button>}
    {more&&!!rest.length&&<GroupedList>
      {rest.map(row=><ListRow key={row.plan.id} title={row.name} subtitle={row.dates+' · '+row.label}
        leading={<Image source={row.photo} style={{width:50,height:50,borderRadius:12}}/>}
        onPress={()=>onOpen(row.plan.id)}/>)}
    </GroupedList>}
  </View>;
}
