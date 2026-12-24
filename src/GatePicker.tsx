import {openLink} from './externalLink';
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {wayfinding} from './wayfinding';
import {useLanguage} from './language';
import {Button,common,Icon,palette,Sheet,T} from './ui';

export function GatePicker({address,onPick,onClose}:{
  address:string;onPick:(name:string)=>void;onClose:()=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const match=wayfinding(address,zh);
  const [failed,error]=useState(false);
  return <Sheet compact title={zh?'对照票面选入口':'Match your ticket'} onClose={onClose}>
    <T raw>{match?.tip}</T>
    <View style={{gap:8}}>
      {match?.choice?.list.map((gate,i)=>{
        const active=i===match.index;
        return <Pressable key={gate.pin} accessibilityRole="button" aria-pressed={active}
          accessibilityLabel={gate[lang]+' · '+gate.pin} onPress={()=>onPick(gate.pin)}
          style={({pressed})=>[common.row,{backgroundColor:active?palette.tint:palette.paper,
            padding:16,minHeight:67,borderRadius:16,borderWidth:1,borderColor:active?palette.accent:'transparent',opacity:pressed?.7:1}]}>
          <View style={{flex:1,gap:4}}>
            <T raw kind="card">{gate[lang]}</T>
            <T raw kind="small">{gate.pin}</T>
          </View>
          <Icon name={active?'done':'chevron'} color={active?palette.accent:palette.muted} size={19}/>
        </Pressable>;
      })}
    </View>
    <T raw kind="small">{zh?'如果票面另有集合点，以订单为准。此处选择不会更改订单。':
      'If your ticket gives another meeting point, follow the ticket. This choice does not change a booking.'}</T>
    {match?.source&&<Button mode="plain" icon="external" onPress={()=>{
      openLink(match.source!).catch(()=>error(true));
    }}>{zh?'查看官方指引':'Official visitor guide'}</Button>}
    {failed&&<T raw kind="small">{zh?'无法打开，请稍后再试。':'Could not open the guide. Try again later.'}</T>}
  </Sheet>;
}
