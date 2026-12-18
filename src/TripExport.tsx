import { useState } from 'react';
import { Platform } from 'react-native';
import type { Place } from './catalog';
import { useLanguage } from './language';
import type { Trip } from './planner';
import { sendFile } from './sendFile';
import { calendarFile, travelCardFile } from './tripFiles';
import { Button, palette, Sheet, T } from './ui';

export function TripExport({trip,catalog,onClose,onCopy}:{trip:Trip;catalog:Place[];onClose:()=>void;onCopy:()=>void}) {
  const lang = useLanguage();
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  async function save(calendar:boolean) {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      const text = calendar ? calendarFile(trip,catalog,lang) : travelCardFile(trip,catalog,lang);
      await sendFile('China-Atlas-'+trip.preferences.start,text,calendar);
      onClose();
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <Sheet title="Take your trip offline" onClose={onClose}>
    <T>Keep your itinerary and Chinese destinations handy without a signal. Private notes, hotel addresses and checklist progress are left out.</T>
    <Button disabled={busy} style={{alignSelf:'stretch'}} icon="download" onPress={()=>save(false)}>
      {Platform.OS==='web'?'Download printable itinerary':'Save or share PDF'}
    </Button>
    <T kind="small">Suggested visit times and Chinese cards to show your driver.</T>
    <Button disabled={busy} style={{alignSelf:'stretch'}} icon="addCalendar" mode="outline" onPress={()=>save(true)}>Export to calendar</Button>
    <T kind="small">One all-day event per day in an .ics file. Import it once to avoid duplicates.</T>
    <Button mode="plain" icon="copy" onPress={()=>{onClose();onCopy();}}>Copy itinerary summary</Button>
    {failed && <T style={{color:palette.warning}}>File unavailable. Try copying your itinerary instead.</T>}
  </Sheet>;
}
