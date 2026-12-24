import {useEffect,useState} from 'react';
import {View} from 'react-native';
import {useLanguage} from './language';
import {Button,common,Panel,T,palette} from './ui';
import {cardNotes,previewDays,type PreviewDay} from './helperApply';
import type {TripProposal} from './helperTrip';
import type {HubTrip} from './tripHub';

export function ProposalCard({proposal,row,answer,disabled,apply,keep}:{proposal:TripProposal;answer:string;row:HubTrip;disabled:boolean;apply:()=>void;keep:()=>void}){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [full,expand]=useState(false);
  const [preview,set]=useState<{proposal:TripProposal;zh:boolean;days?:PreviewDay[]}>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let alive=true;
    expand(false);set(undefined);
    void previewDays(row,proposal,zh).then(days=>{if(alive)set({proposal,zh,days})},
      ()=>{if(alive)set({proposal,zh})});
    return ()=>{alive=false};
  },[row.key,row.updated,proposal,zh,attempt]);
  if(preview?.proposal!==proposal||preview.zh!==zh)return <T raw kind="small">{t('Checking the schedule…','正在核对日程…')}</T>;
  if(!preview.days)return <Panel style={{gap:12}}>
    <T raw>{t('Couldn’t check these changes. Your trip is unchanged.','暂时无法核对调整，行程保持原样。')}</T>
    <Button onPress={()=>retry(v=>v+1)}>{t('Try again','重试')}</Button>
    <Button mode="plain" onPress={keep}>{t('Keep as is','保持原样')}</Button>
  </Panel>;
  const days=preview.days,notes=cardNotes(proposal,days,answer);
  const more=days.length>1||notes.length>2;
  return <Panel style={{gap:12}}>
    <T raw kind="card">{t('Suggested changes','调整建议')}</T>
    {notes.slice(0,full?notes.length:2).map((note,i)=><T raw key={i} kind="small">{note}</T>)}
    {days.slice(0,full?days.length:1).map(d=><View key={d.day} style={{gap:8,paddingTop:12,borderTopWidth:1,borderColor:palette.separator}}>
      <T raw style={{color:palette.ink,fontWeight:'600'}}>{d.title}</T>
      <View testID={'proposal-before-'+d.day} style={{gap:2}}>
        <T raw kind="small" style={{fontWeight:'600'}}>{t('Before','原来')}</T>
        <T raw kind="small">{d.before}</T>
      </View>
      <View testID={'proposal-after-'+d.day} style={{gap:2}}>
        <T raw kind="label">{t('After','调整后')}</T>
        <T raw style={{color:palette.ink,fontWeight:'500'}}>{d.after}</T>
      </View>
      {d.reasons?.map(reason=><T raw kind="small" key={reason}>{reason}</T>)}
    </View>)}
    {more&&<Button mode="plain" icon={full?'up':'down'} onPress={()=>expand(!full)}>{full?t('Show less','收起'):t('See all changes','查看全部调整')}</Button>}
    <View style={common.wrap}>
      <Button disabled={disabled} style={{flexGrow:1}} onPress={apply}>{t('Apply','应用')}</Button>
      <Button mode="plain" disabled={disabled} onPress={keep}>{t('Keep as is','保持原样')}</Button>
    </View>
  </Panel>;
}
