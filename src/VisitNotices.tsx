import {useEffect,useState} from 'react';
import type {Place} from './catalog';
import type {Trip} from './planner';
import {Platform,Pressable,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {cityVisits,noticeRows,suggestedVisits,type NoticeVisit} from './notices';
import {common,Icon,palette,spacing,T} from './ui';

export function VisitNotices({visits,openUrl}:{visits:NoticeVisit[];openUrl:(url:string)=>void}) {
  const zh=useLanguage()==='zh', t=useTranslate();
  return <>{noticeRows(visits).map(({visit,notice})=>{
    const label=visit.name?t(visit.name)+' · '+visit.date:visit.date;
    const source=zh?'查看来源':'View source';
    return <View key={visit.id+visit.date+notice.from+notice.source} testID={'notice-'+visit.id+'-'+visit.date}
      style={{gap:spacing.xs,paddingHorizontal:spacing.xs}}>
      <T raw kind="label">{label}</T>
      <T raw selectable>{notice.text[zh?1:0]}</T>
      <T raw kind="small">{notice.until
        ? (zh?'截至 '+notice.until:'Through '+notice.until)
        : (zh?'出发前请再确认':'Check before you go')}{zh?' · 核实于 ':' · Checked '}{notice.checked}</T>
      <Pressable accessibilityRole="link" accessibilityLabel={source+' · '+label}
        {...(Platform.OS==='web'?{href:notice.source,hrefAttrs:{target:'_blank',rel:'noopener noreferrer'}}:
          {onPress:()=>openUrl(notice.source)})}
        style={[common.row,{alignSelf:'flex-start',minHeight:44,minWidth:44,gap:spacing.xs}]}>
        <Icon name="external" size={16} color={palette.accent}/>
        <T raw kind="label" style={{flexShrink:1}}>{source}</T>
      </Pressable>
    </View>;
  })}</>;
}

export function TripNotices({trip,catalog,openUrl}:{trip:Trip;catalog:Place[];openUrl:(url:string)=>void}) {
  const lang=useLanguage();
  const [extra,setExtra]=useState<{trip:Trip;catalog:Place[];lang:string;visits:NoticeVisit[]}>();
  useEffect(()=>{
    let active=true;
    void suggestedVisits(trip,catalog,lang).then(visits=>{
      if(active&&visits.length) setExtra({trip,catalog,lang,visits});
    },()=>{}); // Keep the saved stops visible if an optional chunk isn't cached.
    return ()=>{active=false};
  },[trip,catalog,lang]);
  const visits=cityVisits(trip.days,catalog);
  if(extra?.trip===trip&&extra.catalog===catalog&&extra.lang===lang) visits.push(...extra.visits);
  return <VisitNotices visits={visits.sort((a,b)=>a.date.localeCompare(b.date))} openUrl={openUrl}/>;
}
