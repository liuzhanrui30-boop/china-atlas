import {useRef, useState} from 'react';
import {View} from 'react-native';
import {useLanguage} from './language';
import {reportURL} from './endpoints';
import {reasons, sendReport, type Reason, type ReportSubject} from './reports';
import {Button, IconButton, Chip, common, Sheet, T} from './ui';

const labels = {
  inaccurate:['Inaccurate','信息有误'], unsafe:['Unsafe','有安全风险'], offensive:['Offensive','令人不适'],
  privacy:['Privacy concern','侵犯隐私'], other:['Other','其他'],
} as const;

export function Report({subject}:{subject:ReportSubject}) {
  const zh=useLanguage()==='zh';
  const answer='answer' in subject;
  const title=answer?(zh?'举报此回答':'Report this answer'):(zh?'举报此内容':'Report this media');
  const [open,show]=useState(false);
  const [reason,select]=useState<Reason>();
  const [state,set]=useState<'idle'|'busy'|'error'|'sent'>('idle');
  const sending=useRef(false);
  async function submit(){
    if(!reason||sending.current)return;
    sending.current=true;
    set('busy');
    try {
      await sendReport(reportURL,subject,reason);
      set('sent');
    } catch {set('error')}
    finally {sending.current=false}
  }
  return <>
    {answer?<View style={{alignSelf:'flex-end'}}><IconButton name="flag" label={title} tone="bare" onPress={()=>show(true)}/></View>:
      <Button mode="plain" icon="flag" style={{alignSelf:'flex-start'}} onPress={()=>show(true)}>{title}</Button>}
    {open&&<Sheet title={title} onClose={()=>show(false)}>
      {state==='sent'?<View accessibilityLiveRegion="polite"><T raw>{zh?'举报已提交给客服。':'Report sent to support.'}</T></View>:<>
        <T raw>{answer?(zh?'只将这条回答和原因发送给客服。请先检查是否含有私人信息。':'Only this answer and your reason go to support. Check for private details first.'):
          (zh?'只将这条内容的编号和原因发送给客服。':'Only the media ID and your reason go to support.')}</T>
        {answer&&<T raw kind="small" selectable>{subject.answer}</T>}
        <View style={common.wrap}>{reasons.map(item=><Chip key={item} label={labels[item][zh?1:0]} selected={item===reason}
          disabled={state==='busy'} onPress={()=>select(item)}/>)}</View>
        {state==='error'&&<View accessibilityLiveRegion="polite"><T raw>{zh?'无法确认是否已提交，请检查网络和举报内容后重试。':'Couldn’t confirm delivery. Check your connection and report, then try again.'}</T></View>}
        <Button disabled={!reason||state==='busy'} onPress={()=>void submit()}>{state==='busy'?(zh?'正在提交…':'Sending…'):(zh?'提交举报':'Send report')}</Button>
      </>}
    </Sheet>}
  </>;
}
