import {openLink} from './externalLink';
import {useMemo,useState} from 'react';
import {Pressable, View} from 'react-native';
import type {Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import type {Preferences,Trip} from './planner';
import {gapText,sightWarnings} from './signatureAdvice';
import {connectionCaution} from './routeGuide';
import {common,palette,T} from './ui';

export function SightWarnings({trip,catalog,apply,review,copy=false}:{
  trip:Trip;catalog:Place[];apply:(p:Preferences)=>void;review:()=>void;copy?:boolean;
}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const [failed,setFailed]=useState(false);
  const gaps=useMemo(()=>sightWarnings(trip,catalog,copy),[trip,catalog,copy]);
  const transfer=trip.days.at(-1)?.rail&&connectionCaution(trip,zh);
  if(!gaps.length&&!transfer)return null;
  return <View accessibilityLiveRegion="polite" style={common.stack} testID="sight-warnings">
    {transfer&&<T raw kind="small">{transfer}</T>}
    {gaps.map(gap=>{
      const {message,action}=gapText(gap,zh,t);
      if(gap.choice)return <T key={gap.place.id} raw kind="small">{message}</T>;
      if(gap.winter)return <View key={gap.place.id}>
        <T raw kind="small">{message}</T>
        {!!gap.place.url&&<Pressable accessibilityRole="link" style={{minHeight:44,justifyContent:'center'}}
          onPress={()=>void openLink(gap.place.url!).catch(()=>setFailed(true))}>
          <T raw kind="label">{zh?'冰雪大世界官方公告':'Official ice park notice'}</T>
        </Pressable>}
        {failed&&<T raw kind="small">{zh?'暂时打不开公告，请联网后重试。':'Couldn’t open the notice. Check your connection and try again.'}</T>}
      </View>;
      if(!action)return null;
      return <Pressable key={gap.place.id} accessibilityRole="button" accessibilityLabel={message+' '+action}
        style={{minHeight:44,justifyContent:'center',alignItems:'flex-start',gap:4}}
        onPress={()=>gap.plan?apply(gap.plan):review()}>
        <T raw kind="small" style={{color:palette.warning}}>{message}</T>
        <T raw kind="label">{action}</T>
      </Pressable>;
    })}
    {copy&&gaps.some(g=>g.plan)&&<T raw kind="small">{zh?'调整后另存为新行程，原行程保留。':'Changes make a new trip. Your original stays saved.'}</T>}
  </View>;
}
