import {useMemo,useState} from 'react';
import {View} from 'react-native';
import {useLanguage} from './language';
import {Button,common,Panel,T,palette} from './ui';
import {changeRows} from './helperApply';
import {helperTrip,type TripProposal} from './helperTrip';
import type {HubTrip} from './tripHub';

export function ProposalCard({proposal,row,disabled,apply,keep}:{proposal:TripProposal;row:HubTrip;disabled:boolean;apply:()=>void;keep:()=>void}){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [full,expand]=useState(false);
  const days=useMemo(()=>changeRows(helperTrip(row),proposal.trip,zh),[proposal,row,zh]);
  const notes=proposal.changes.filter(s=>!days.length||!/^Day \d+ · |^第 \d+ 天 · /.test(s)||!s.includes(' → '));
  const more=days.length>1||notes.length>2;
  return <Panel style={{gap:12}}>
    <T raw kind="card">{t('Suggested changes','调整建议')}</T>
    {notes.slice(0,full?notes.length:2).map((note,i)=><T raw key={i} kind="small">{note}</T>)}
    {days.slice(0,full?days.length:1).map(d=><View key={d.day} style={{gap:4,paddingTop:8,borderTopWidth:1,borderColor:palette.separator}}>
      <T raw kind="label">{zh?'第 '+d.day+' 天':'Day '+d.day}</T>
      <T raw kind="small">{t('Before','原来')+' · '+d.before}</T>
      <T raw>{t('After','调整后')+' · '+d.after}</T>
    </View>)}
    {more&&<Button mode="plain" icon={full?'up':'down'} onPress={()=>expand(!full)}>{full?t('Show less','收起'):t('See all changes','查看全部调整')}</Button>}
    <View style={common.wrap}>
      <Button disabled={disabled} style={{flexGrow:1}} onPress={apply}>{t('Apply','应用')}</Button>
      <Button mode="plain" disabled={disabled} onPress={keep}>{t('Keep as is','保持原样')}</Button>
    </View>
  </Panel>;
}
