import {useEffect,useState} from 'react';
import {lazyPage} from './lazyPage';
import {agencyURL} from './endpoints';
import {useLanguage} from './language';
import {GroupedList,ListRow,T} from './ui';
import type {TripSource} from './tripHub';
import type {Agency} from './agency';
import {readAgency} from './agencyClient';

const AgencyForm=lazyPage(()=>import('./AgencyForm').then(file=>file.AgencyForm),true);

function useAgency(){
  const [agency,set]=useState<Agency>();
  useEffect(()=>{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8000);
    void readAgency(agencyURL,controller.signal).then(value=>{
      if(!controller.signal.aborted)set(value);
    }).catch(()=>{}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);controller.abort()};
  },[]);
  return agency;
}

export function AgencyEntry({currentTrip,openUrl}:{currentTrip?:TripSource;openUrl:(url:string)=>void}){
  const agency=useAgency(),zh=useLanguage()==='zh';
  const [open,show]=useState(false);
  if(!agency)return null;
  return <>
    <GroupedList>
      <ListRow rawTitle title={zh?'请旅行社规划行程':'Plan with a travel agency'} icon="people" onPress={()=>show(true)}/>
    </GroupedList>
    {open&&<AgencyForm {...{agency,currentTrip,openUrl}} onClose={()=>show(false)}/>}
  </>;
}

export function AgencyPrivacy(){
  const agency=useAgency(),zh=useLanguage()==='zh';
  if(!agency)return null;
  return <T raw>{zh?
    '申请行程规划时，客服会将表单、联系邮箱和你选择附上的行程摘要交给'+agency.legalName+'（许可证号 '+agency.licence+'）。邮箱仅用于回复这次请求。请求与账号无关，90 天后删除，也可凭回执提前删除。':
    'If you request planning, support shares your form, contact email and optional trip summary with '+agency.legalName+' (licence '+agency.licence+'). Your email is only for this request. Requests are separate from accounts and deleted after 90 days or sooner with your receipt.'}</T>;
}
