import {useEffect,useState} from 'react';
import {Platform} from 'react-native';
import {read,write} from './storage';
import {T} from './ui';
import {useLanguage} from './language';

const key='departure-reminder-v1';
let seen=false;
export function DepartureReminder(){
  const zh=useLanguage()==='zh';
  const [visible]=useState(()=>{
    if(Platform.OS==='ios'||seen)return false;
    try{return !read(key)}catch{return true}
  });
  useEffect(()=>{
    if(!visible)return;
    seen=true;
    try{write(key,'yes')}catch{/* A blocked storage write lasts for this session only. */}
  },[visible]);
  if(!visible)return null;
  return <T raw kind="small">{zh?'出发前购买通行证和使用 Google 登录更方便。抵达中国后，Google Play 可能无法打开。':
    'Buying a pass and signing in with Google are easier before you arrive in China. Google Play may not open there.'}</T>;
}
