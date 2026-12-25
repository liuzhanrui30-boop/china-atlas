import {useMemo} from 'react';
import {Pressable, View} from 'react-native';
import type {Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import type {Preferences,Trip} from './planner';
import {gapText,signatureAdvice} from './signatureAdvice';
import {connectionCaution} from './routeGuide';
import {common,palette,T} from './ui';

export function SightWarnings({trip,catalog,apply,review,copy=false}:{
  trip:Trip;catalog:Place[];apply:(p:Preferences)=>void;review:()=>void;copy?:boolean;
}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const gaps=useMemo(()=>signatureAdvice(trip,catalog),[trip,catalog]);
  const transfer=trip.days.at(-1)?.rail&&connectionCaution(trip,zh);
  if(!gaps.length&&!transfer)return null;
  return <View accessibilityLiveRegion="polite">
    {transfer&&<T raw kind="small">{transfer}</T>}
    {gaps.map(gap=>{
      const {message,action}=gapText(gap,zh,t);
      return <Pressable key={gap.place.id} accessibilityRole="button" accessibilityLabel={message+' '+action}
        style={[common.wrap,{minHeight:44,alignItems:'center'}]}
        onPress={()=>gap.plan?apply(gap.plan):review()}>
        <T raw kind="small" style={{color:palette.warning}}>{message}</T>
        <T raw kind="label">{action}</T>
      </Pressable>;
    })}
    {copy&&gaps.some(g=>g.plan)&&<T raw kind="small">{zh?'调整后另存为新行程，原行程保留。':'Changes make a new trip. Your original stays saved.'}</T>}
  </View>;
}
