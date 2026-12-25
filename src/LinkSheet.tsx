import {TimeChoice,SharedTitle,SharedReview} from './SharedReview';
import type {Trip} from './planner';
import type {Place} from './catalog';
import type {ReviewRoute} from './sharedDays';
import {readSharedTrip,tripLink} from './preview';
import {tripGuide} from './guideLinks';
import {useMemo,useState} from 'react';
import {Platform,Share} from 'react-native';
import {useLanguage} from './language';
import {Button,palette,Sheet,T} from './ui';

export function SharedTrip({hash,catalog,device,onClose,onSave}:{
  hash:string;catalog:Place[];device?:ReviewRoute;onClose:()=>void;onSave:(trip:Trip)=>void;
}){
  const trip=useMemo(()=>readSharedTrip(hash,catalog),[hash,catalog]);
  return <Sheet title="Shared trip" onClose={onClose}>
    {trip ? <>
      <SharedTitle plan={trip}/>
      <SharedReview incoming={trip} device={device} catalog={catalog}/>
      <Button onPress={()=>{onClose();onSave(trip)}}>Save as new trip</Button>
    </> : <T>This itinerary link is incomplete or no longer supported.</T>}
  </Sheet>;
}

export function LinkSheet({url:baseLink,trip,title:guideTitle,route=false,invite=false,onClose,onCopy}:{
  url?:string;trip?:Trip;title?:string;route?:boolean;invite?:boolean;onClose:()=>void;onCopy:(url:string)=>void;
}){
  const zh=useLanguage()==='zh';
  const title=trip?tripGuide(trip,zh).title:guideTitle!;
  const [timing,setTiming]=useState(false);
  const [visible,reveal]=useState(false);
  const url=trip&&(timing||!baseLink)?tripLink(trip,timing):baseLink??'';
  const [failed,setFailed]=useState(false);
  const web=Platform.OS==='web';
  const share=async()=>{
    try{
      if(web)await navigator.share({title,url});
      else await Share.share(Platform.OS==='ios'?{title,url}:{title,message:title+'\n'+url});
    }catch(error){
      if((error as {name?:string})?.name!=='AbortError')setFailed(true);
    }
  };
  return <Sheet title={route?'Share route':'Share this itinerary'} onClose={onClose}>
    {trip?<SharedTitle plan={trip}/>:<T raw kind="card">{title}</T>}
    {invite&&<T raw>{zh?'接收者需要先通过邀请链接访问应用。':'Recipients must already have invitation access.'}</T>}
    <T raw kind="small">{route?(zh?'仅分享公开攻略。日期、人数和预算设置不会包含在内。':'Shares the public guide only. Your dates, travellers and budget settings stay private.'):
      zh?'包括日期、城市、景点、人数、行程偏好与预算档位。酒店地址、自填金额、私人备注、浏览记录和清单进度不会分享。':'Includes dates, stops, party size, preferences and budget tier. Hotel addresses, custom costs, private notes, history and checklist progress stay private.'}</T>
    <TimeChoice trip={trip} checked={timing} onChange={setTiming}/>
    {visible&&<T raw selectable kind="small">{url}</T>}
    <Button mode="plain" icon={visible?'up':'down'} onPress={()=>reveal(!visible)}>{visible?(zh?'隐藏链接':'Hide link'):(zh?'查看链接':'Show link')}</Button>
    {(!web||typeof navigator!=='undefined'&&typeof navigator.share==='function')&&<Button icon="share" onPress={share}>{zh?'系统分享':'Share via…'}</Button>}
    <Button icon="copy" mode="soft" onPress={()=>onCopy(url)}>{route?(zh?'复制攻略链接':'Copy guide link'):'Copy itinerary link'}</Button>
    {failed&&<T raw style={{color:palette.warning}}>{zh?'系统分享暂不可用，请复制链接。':'Sharing is unavailable. Copy the link instead.'}</T>}
  </Sheet>;
}
