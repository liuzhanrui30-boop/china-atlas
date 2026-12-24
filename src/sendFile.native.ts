import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { printToFileAsync } from 'expo-print';

export async function sendFile(name:string, content:string, calendar:boolean) {
  if (!await isAvailableAsync()) throw new Error('Sharing unavailable');
  const file = calendar ? new File(Paths.cache,name+'.ics') : new File((await printToFileAsync({html:content})).uri);
  try {
    if(calendar){file.create({overwrite:true});await file.write(content);}
    await shareAsync(file.uri, {
      mimeType:calendar?'text/calendar':'application/pdf',
      UTI:calendar?'com.apple.ical.ics':'com.adobe.pdf',dialogTitle:'China Atlas',
    });
  } finally {
    if (file.exists) file.delete();
  }
}

export async function saveAccountData(content:string){
  if(!await isAvailableAsync())throw new Error('Sharing unavailable');
  const file=new File(Paths.cache,'china-atlas.json');
  try{
    file.create({overwrite:true});
    await file.write(content);
    await shareAsync(file.uri,{mimeType:'application/json',UTI:'public.json',dialogTitle:'China Atlas'});
  }finally{
    if(file.exists)file.delete();
  }
}

export async function savePassImage(name:string,base64:string){
  if(!await isAvailableAsync())throw new Error('Sharing unavailable');
  const image=new File(Paths.cache,name+'.png');
  try{
    image.create({overwrite:true});
    await image.write(base64,{encoding:'base64'});
    await shareAsync(image.uri,{mimeType:'image/png',UTI:'public.png',dialogTitle:'China Atlas'});
  }finally{
    if(image.exists)image.delete();
  }
}
