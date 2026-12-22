import {useState} from 'react';
import {Image,Pressable,View} from 'react-native';
import {Postcard,ProgressDial} from './Postcard';
import {tripRange} from './dates';
import {useLanguage} from './language';
import {useChinaDate} from './useChinaDate';
import {images} from './regionMedia';
import {baseName,dayLabel,regionalDays,regionalGuide,routeBases,type RegionId} from './regionPlan';
import type {RegionRecord} from './regionStore';
import {regionalTasks} from './regionTasks';
import {Button,common,GroupedList,Icon,ListRow,Panel,T} from './ui';

export function RegionalShelf({records,onOpen,compact=false,kit=false}:{
  records:RegionRecord[];onOpen:(id:RegionId,prep?:boolean,today?:boolean)=>void;compact?:boolean;kit?:boolean;
}){
  const [more,expand]=useState(false);
  const lang=useLanguage(),zh=lang==='zh';
  const today=useChinaDate();
  if(!records.length)return null;
  const sorted=records.map(({plan,done,updated})=>{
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
    return {plan,updated,end,name,bases,label,when,summary,checked,total:pending.length,next,dates:tripRange(plan.start,end,lang),
      priority:end<today?2:plan.start<=today?0:1,photo:images[plan.id+(active?.picks[0]??plan.order[0])]!.source};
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
    </GroupedList>:<Panel style={{padding:0,overflow:'hidden',borderRadius:28,gap:0}}>
      <Postcard id="savedPostcard" source={first.photo} kicker={first.when} icon={first.summary?'locate':'calendar'}
        title={first.name} subtitle={[first.dates,first.bases!==first.name?first.bases:''].filter(Boolean).join('  ·  ')}
        label={first.name+' · '+first.dates+' · '+first.bases} onPress={()=>onOpen(first.plan.id)}/>
      <View style={{paddingHorizontal:18,paddingVertical:16,gap:14}}>
        {first.summary?<View style={common.row}>
          <Icon name="navigate" size={22}/><View style={{flex:1,gap:2}}>
            <T kind="label" raw>{zh?'今天 · 中国时间':'Today in China'}</T>
            <T raw kind="card">{first.summary}</T>
          </View>
        </View>:first.priority!==2&&<Pressable accessibilityRole="button" onPress={()=>onOpen(first.plan.id,true)}
          style={({pressed})=>[common.row,{minHeight:48,gap:13},pressed&&{opacity:.68}]}>
          <ProgressDial count={first.checked} total={first.total} size={44}/>
          <View style={{flex:1,gap:3}}>
            <T raw kind="label">{(zh?'行前准备 ':'Prepare ')+first.label}</T>
            <T raw kind="card" style={{fontSize:16,lineHeight:21}}>{first.next?.name??(zh?'已完成出发清单':'Checklist complete')}</T>
          </View>
          <Icon name="chevron" size={17}/>
        </Pressable>}
        {first.summary?<Button style={{alignSelf:'stretch',minHeight:48}} icon="calendar" onPress={()=>onOpen(first.plan.id,false,true)}>{zh?'打开今日安排':'Open today’s plan'}</Button>:
          <Button style={{alignSelf:'stretch',minHeight:48}} icon="trip" onPress={()=>onOpen(first.plan.id)}>Open trip</Button>}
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
