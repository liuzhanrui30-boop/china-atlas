import {useEffect,useState} from 'react';
import {Platform} from 'react-native';
import {read,write} from './storage';
import {T} from './ui';
import {useAccount} from './account';
import {useHelperStatus} from './helperStatus';
import {passLine} from './passDates';
import {useLanguage} from './language';

const key='departure-reminder-v1';
let seen=false;

function useMarkShown(shown:boolean){
  useEffect(()=>{
    if(!shown||seen)return;
    seen=true;
    try{write(key,'yes')}catch{/* A blocked storage write lasts for this session only. */}
  },[shown]);
}

function AccountReminder({zh,fallback}:{zh:boolean;fallback:string}){
  const {status,checking,lost}=useHelperStatus();
  // Don't use up the reminder if the traveller leaves while status is loading.
  useMarkShown(!checking||!!status);
  if(checking&&!status)return null;
  const pass=!lost&&status?.passes?.[0];
  return <T raw kind="small">{pass?passLine(pass,zh):fallback}</T>;
}

export function DepartureReminder(){
  const {snapshot,restoring}=useAccount();
  const zh=useLanguage()==='zh';
  const [visible]=useState(()=>{
    if(Platform.OS==='ios'||seen)return false;
    try{return !read(key)}catch{return true}
  });
  useMarkShown(visible&&!restoring&&!snapshot);
  if(!visible||restoring)return null;
  const reminder=zh?'出发前购买通行证和使用 Google 登录更方便。抵达中国后，Google Play 可能无法打开。':
    'Buying a pass and signing in with Google are easier before you arrive in China. Google Play may not open there.';
  return snapshot?<AccountReminder zh={zh} fallback={reminder}/>:<T raw kind="small">{reminder}</T>;
}
