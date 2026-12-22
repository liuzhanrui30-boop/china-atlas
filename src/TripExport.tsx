import {useState} from 'react';
import {Platform} from 'react-native';
import type {ExportSource} from './dayPass';
import {PassSheet} from './PassSheet';
import {useLanguage} from './language';
import {regionCalendar,regionReminders,regionTravelCard} from './regionFiles';
import {sendFile} from './sendFile';
import {calendarFile,preparationCalendar,travelCardFile} from './tripFiles';
import {Button,GroupedList,ListRow,palette,Sheet,T} from './ui';

type Props={initial:number;source:ExportSource;onOffline:()=>void;onClose:()=>void;onCopy?:()=>void};
export function TripExport({source,initial,onClose,onCopy,onOffline}:Props){
  const lang=useLanguage(),zh=lang==='zh';
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [pass,showPass]=useState(false);
  const region='plan' in source;
  const preparation=region?regionReminders(source.plan,source.done,lang):preparationCalendar(source.trip,source.catalog,lang);
  const label=region?source.plan.id+'-'+source.plan.start:source.trip.preferences.start;
  const web=Platform.OS==='web';
  async function save(which:'prep'|'guide'|'calendar'){
    if(busy)return;
    setFailed(false);setBusy(true);
    try{
      const text=which==='prep'?preparation.file:which==='calendar'?
        region?regionCalendar(source.plan,lang):calendarFile(source.trip,source.catalog,lang):
        region?regionTravelCard(source.plan,lang):travelCardFile(source.trip,source.catalog,lang);
      await sendFile((which==='prep'?'China-Atlas-Prep-':'China-Atlas-')+label,text,which!=='guide');
      onClose();
    }catch{setFailed(true)}finally{setBusy(false)}
  }
  if(pass)return <PassSheet {...{source,initial,onClose}} onBack={()=>showPass(false)}/>;
  return <Sheet title="Take your trip offline" onClose={onClose}>
    <GroupedList>
      <ListRow icon="photo" title={zh?'每日路线卡':'Day card'} subtitle={zh?'下载中英双语图片，断网也能出示。':'A bilingual image to keep on your phone.'}
        onPress={busy?undefined:()=>showPass(true)}/>
      <ListRow icon="download" title={web?region?'Download route':'Download printable itinerary':'Save or share PDF'} onPress={busy?undefined:()=>save('guide')}/>
      {web&&!!process.env.EXPO_PUBLIC_PAGES_BASE&&<ListRow icon="offline" title={zh?'检查离线地图和行程照片':'Check offline maps & photos'} onPress={busy?undefined:onOffline}/>}
    </GroupedList>
    <T raw kind="small">{zh?'文件含日期和公共目的地。酒店地址、个人备注、预订信息和支出明细保留在本机。':'Files include dates and public destinations. Hotel addresses, notes, booking records and expenses stay private.'}</T>
    <GroupedList>
      <ListRow icon="addCalendar" title={region?'Add to calendar':'Export to calendar'} onPress={busy?undefined:()=>save('calendar')}/>
      {!!preparation.count&&<ListRow icon="calendar" title={zh?'导出行前提醒':'Export preparation reminders'}
        onPress={busy?undefined:()=>save('prep')}/>}
    </GroupedList>
    <T kind="small">One all-day event per day in an .ics file. Import it once to avoid duplicates.</T>
    {!!preparation.count&&<T raw kind="small">{zh?'行前提醒单独导出，仅含未完成事项，共 '+preparation.count+' 个未来日期。按日历当地时间上午 9 点提醒，请检查通知设置。':
      'Separate reminders cover unfinished tasks on '+preparation.count+(preparation.count===1?' future date':' future dates')+' at 9 am in your calendar’s local time. Check notification settings.'}</T>}
    {onCopy&&<Button mode="plain" icon="copy" disabled={busy} onPress={()=>{onClose();onCopy()}}>Copy itinerary summary</Button>}
    {failed&&<T raw style={{color:palette.warning}}>{zh?'未能导出，请重试或截屏保存。':'Export failed. Try again or save a screenshot.'}</T>}
  </Sheet>;
}
