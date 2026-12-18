import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { printToFileAsync } from 'expo-print';

export async function sendFile(name:string, content:string, calendar:boolean) {
  if (!await isAvailableAsync()) throw new Error('Sharing unavailable');
  const file = calendar ? new File(Paths.cache,name+'.ics') : new File((await printToFileAsync({html:content})).uri);
  try {
    if(calendar){file.create({overwrite:true});file.write(content);}
    await shareAsync(file.uri, {
      mimeType:calendar?'text/calendar':'application/pdf',
      UTI:calendar?'com.apple.ical.ics':'com.adobe.pdf',dialogTitle:'China Atlas',
    });
  } finally {
    if (file.exists) file.delete();
  }
}
