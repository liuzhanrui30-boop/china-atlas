import { useState } from 'react';
import { Platform } from 'react-native';
import type { Place } from './catalog';
import { useLanguage } from './language';
import type { Trip } from './planner';
import { sendFile } from './sendFile';
import { calendarFile, preparationCalendar,travelCardFile } from './tripFiles';
import { Button, palette, Sheet, T } from './ui';

export function TripExport({trip,catalog,onClose,onCopy,onOffline}:{onOffline:()=>void;trip:Trip;catalog:Place[];onClose:()=>void;onCopy:()=>void}) {
  const lang = useLanguage();
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const preparation=preparationCalendar(trip,catalog,lang);
  async function save(calendar:boolean,reminders=false) {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      const text = reminders?preparation.file:calendar ? calendarFile(trip,catalog,lang) : travelCardFile(trip,catalog,lang);
      await sendFile((reminders?'China-Atlas-Prep-':'China-Atlas-')+trip.preferences.start,text,calendar);
      onClose();
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <Sheet title="Take your trip offline" onClose={onClose}>
    <T>Keep your itinerary and Chinese destinations handy without a signal. Private notes, hotel addresses and checklist progress are left out.</T>
    <Button disabled={busy} style={{alignSelf:'stretch'}} icon="download" onPress={()=>save(false)}>
      {Platform.OS==='web'?'Download printable itinerary':'Save or share PDF'}
    </Button>
    <T kind="small">Suggested visit times and Chinese cards to show your driver.</T>
    {Platform.OS==='web'&&!!process.env.EXPO_PUBLIC_PAGES_BASE&&<Button icon="offline" mode="soft" disabled={busy} onPress={onOffline}>{lang==='zh'?'检查离线地图和行程照片':'Check offline maps & photos'}</Button>}
    <Button disabled={busy} style={{alignSelf:'stretch'}} icon="addCalendar" mode="outline" onPress={()=>save(true)}>Export to calendar</Button>
    <T kind="small">One all-day event per day in an .ics file. Import it once to avoid duplicates.</T>
    {!!preparation.count&&<>
      <Button disabled={busy} style={{alignSelf:'stretch'}} icon="calendar" mode="soft" onPress={()=>save(true,true)}>
        {lang==='zh'?'导出行前提醒':'Export preparation reminders'}
      </Button>
      <T raw kind="small">{lang==='zh'?('共 '+preparation.count+' 个未来日期，按导入日历的当地时间上午 9 点提醒。同日事项合并，请检查日历通知设置。'):
        preparation.count+(preparation.count===1?' future date':' future dates')+' · 9 am in your calendar’s local time. Same-day tasks are grouped. Check your calendar notification settings.'}</T>
    </>}
    <Button mode="plain" icon="copy" onPress={()=>{onClose();onCopy();}}>Copy itinerary summary</Button>
    {failed && <T style={{color:palette.warning}}>File unavailable. Try copying your itinerary instead.</T>}
  </Sheet>;
}
