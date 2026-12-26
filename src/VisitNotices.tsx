import {useEffect,useState} from 'react';
import type {Place} from './catalog';
import type {Trip} from './planner';
import {Platform,Pressable,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {cityVisits,noticeDate,noticePeriod,noticeRows,suggestedVisits,type NoticeVisit} from './notices';
import {common,Icon,palette,spacing,T} from './ui';

export function VisitNotices({visits,openUrl}:{visits:NoticeVisit[];openUrl:(url:string)=>void}) {
  const zh=useLanguage()==='zh', t=useTranslate();
  const [expanded,setExpanded]=useState<string[]>([]);
  const rows=noticeRows(visits);
  return <>{rows.map(({visit,notice},i)=>{
    const key=[visit.id,visit.date,notice.from,notice.source].join('/');
    const shown=expanded.includes(key);
    const date=noticeDate(visit.date,zh), k=zh?1:0;
    const period=noticePeriod(notice,zh);
    const heading=notice.closed?(zh?'暂时关闭':'Closed for now'):(zh?'临时调整':'Temporary change');
    const more=shown?(zh?'收起详情':'Hide details'):(zh?'查看详情':'Details');
    const sources=[notice.source,...(notice.additionalSources??[])];
    const testID='notice-'+visit.id+'-'+visit.date+(rows[i-1]?.visit===visit?'-'+notice.from:'');
    return <View key={key} testID={testID} accessibilityRole={notice.closed?'alert':undefined}
      style={{gap:spacing.xs,paddingHorizontal:spacing.xs}}>
      <View style={[common.row,{gap:spacing.xs}]}>
        <Icon name="alert" size={18} color={palette.accent}/>
        <T raw kind="card" style={{flex:1,color:notice.closed?palette.warning:palette.ink}}>{heading}</T>
      </View>
      {!!visit.name&&<T raw kind="small">{t(visit.name)+' · '+date}</T>}
      <T raw kind="small">{period}</T>
      <T raw selectable>{notice.text[k]}</T>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:shown}} aria-expanded={shown}
        accessibilityLabel={more+' · '+(visit.name?t(visit.name)+' · ':'')+period}
        onPress={()=>setExpanded(keys=>shown?keys.filter(v=>v!==key):[...keys,key])}
        style={[common.row,{alignSelf:'flex-start',minHeight:44,minWidth:44,gap:spacing.xs}]}>
        <T raw kind="label">{more}</T><Icon name={shown?'up':'down'} size={16} color={palette.accent}/>
      </Pressable>
      {shown&&<>
        {!!notice.detail&&<T raw selectable>{notice.detail[k]}</T>}
        {!!notice.caution&&<T raw>{notice.caution[k]}</T>}
        <T raw kind="small">{(zh?'核实于 ':'Checked ')+noticeDate(notice.checked,zh)}</T>
        {sources.map((url,index)=>{
          const source=(zh?'查看来源':'View source')+(sources.length>1?' '+(index+1):'');
          return <Pressable key={url} accessibilityRole="link" accessibilityLabel={source+' · '+(visit.name?t(visit.name)+' · ':'')+period}
            {...(Platform.OS==='web'?{href:url,hrefAttrs:{target:'_blank',rel:'noopener noreferrer'}}:
              {onPress:()=>openUrl(url)})}
            style={[common.row,{alignSelf:'flex-start',minHeight:44,minWidth:44,gap:spacing.xs}]}>
            <Icon name="external" size={16} color={palette.accent}/>
            <T raw kind="label" style={{flexShrink:1}}>{source}</T>
          </Pressable>;
        })}
      </>}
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
