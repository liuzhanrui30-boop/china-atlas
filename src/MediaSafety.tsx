import {useState} from 'react';
import {useLanguage} from './language';
import {changeBlocks} from './mediaBlocks';
import {Report} from './Report';
import {Button,T} from './ui';

export function MediaSafety({item,close}:{item?:{id:string;author:string};close?:()=>void}){
  const zh=useLanguage()==='zh';
  const [error,fail]=useState(false);
  return <>
    {item&&<Report subject={{media:item.id}}/>}
    <Button mode="plain" onPress={()=>{
      try{changeBlocks(item?.author);close?.()}catch{fail(true)}
    }}>{item?(zh?'屏蔽这位发布者':'Block this contributor'):(zh?'取消屏蔽所有发布者':'Unblock all contributors')}</Button>
    {error&&<T raw>{zh?'设置未保存，请检查设备存储。':'Couldn’t save this setting. Check device storage.'}</T>}
  </>;
}
