import type {Pass} from './billing';
import {displayDate} from './dates';

// Pass instants use China standard time, independent of the device's zone.
const chinaTime=(ms:number)=>new Date(ms+8*3600000).toISOString();
export const chinaDay=(ms:number)=>chinaTime(ms).slice(0,10);

export const pendingPass=(zh:boolean)=>process.env.EXPO_OS==='ios'?(zh?'通行证正在确认中。':'Waiting for pass confirmation.'):
  zh?'等待 Google Play 确认。':'Waiting for Google Play to confirm.';

export function passLine(pass:Pass,zh:boolean){
  const date=(ms:number)=>displayDate(chinaDay(ms),zh?'zh':'en');
  switch(pass.state){
    case 'pending':return pendingPass(zh);
    case 'scheduled':return zh?'通行证将于 '+date(pass.startsAt)+' 生效':'Your pass starts on '+date(pass.startsAt);
    case 'active':{
      // The end is exclusive. Only a midnight end belongs to the previous usable day.
      const end=pass.endsAt;
      if(chinaDay(end)!==chinaDay(end-1))return (zh?'最后可用日：':'Last day: ')+date(end-1);
      const time=chinaTime(end).slice(11,16);
      return zh?'通行证有效期至 '+date(end)+' '+time+'（中国时间）':'Ends '+date(end)+' at '+time+' China time';
    }
    case 'ended':return process.env.EXPO_OS==='ios'?(zh?'通行证已到期。':'Your pass ended.'):
      zh?'通行证已到期，等待 Google Play 确认。':'Your pass ended. Waiting for Google Play.';
  }
}
