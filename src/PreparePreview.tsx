import {TripNotices} from './VisitNotices';
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import type {Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import {type Trip} from './planner';
import {preparation,taskDate,taskHeading} from './preparation';
import {Button,common,Icon,palette,Panel,T,type IconName} from './ui';

export function PreparePreview({trip,catalog,openUrl}:{trip:Trip;catalog:Place[];openUrl:(url:string)=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const {tasks}=preparation(trip,catalog,lang);
  const [selected,set]=useState<string>();
  return <Panel style={{gap:4}}>
    <T raw kind="card">{zh?'出发前先做什么':'What to do first'}</T>
    <T raw kind="small">{zh?'这些是建议核对时间。实际预约窗口以官方公告为准。保存行程后可逐项打勾。':'These are suggested reminders. Check official release dates for tickets. Save the trip to tick items off.'}</T>
    <TripNotices {...{trip,catalog,openUrl}}/>
    {tasks.map(task=>{
      const open=(selected??tasks[0]?.id)===task.id;
      const icon:IconName=task.id.startsWith('hotel')?'bed':task.id.startsWith('rail')?'train':task.id.startsWith('book')?'ticket':task.id==='data'?'phone':task.id==='alipay'?'wallet':'checklist';
      return <View key={task.id} style={{gap:4}}>
        <View style={common.rule}/>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} aria-expanded={open} style={[common.row,{minHeight:60,paddingVertical:4}]}
          onPress={()=>set(open?'':task.id)}>
          <Icon name={icon} size={19}/>
          <View style={{flex:1}}>
            <T raw kind="label">{taskDate(task,zh)}</T>
            <T raw style={{color:palette.ink,fontWeight:'500'}}>{taskHeading(trip,task,zh,t)}</T>
          </View>
          <Icon name={open?'up':'down'} size={16}/>
        </Pressable>
        {open&&<>
          <T>{task.detail}</T>
          {!!task.url&&<Button icon="external" mode="plain" onPress={()=>openUrl(task.url!)}>{task.link??'Open guide'}</Button>}
        </>}
      </View>;
    })}
  </Panel>;
}
