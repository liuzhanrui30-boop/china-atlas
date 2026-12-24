import {VisitNotices} from './VisitNotices';
import {regionalClosure} from './regionAccess';
import {fullyClosed,regionalNoticeId} from './notices';
import {useChinaDate} from './useChinaDate';
import {openLink} from './externalLink';
import locations from './regionLocations.json';
import {isRegionId,recommendedPlan,regionalDays,regionalGuide,type RegionalPreferences} from './regionPlan';
import {readRegionPlans} from './regionStore';
import {regionalDuration} from './RegionOptions';
import {amap,visit,plans,related} from './visit';
import {images} from './regionMedia';
import { Navigate } from './Navigate';
import { cities, type Place } from './catalog';
import {LocalMedia} from './LocalMedia';
import { Image, Pressable, View } from 'react-native';
import {Gallery} from './LiveTools';
import { regions } from './regions';
import { Button, GroupedList, HeroHeader, ListRow, radius, T, Panel,common,Sheet,IconButton,palette } from './ui';
import {useState} from 'react';
import {useLanguage,useTranslate} from './language';
import {regionIdeas,saveDays,savedDays} from './regional';
import {GuideHeading} from './GuideHeading';
import {regionSections, sectionRows, type RegionSection} from './guideSections';

export function RegionPage({ section, onSection, region, onBack, onCity,onShow,onCopy,onPlace,initialPick,onJourney }: {
  section?: RegionSection; onSection: (section: RegionSection) => void;
  onJourney:(plan?:RegionalPreferences)=>void;
  onPlace:(place:Place)=>void; initialPick?:number;
  onShow:(en:string,cn:string)=>void; onCopy:(s:string)=>void;
  region: typeof regions[number]; onBack: () => void; onCity: (name: string) => void;
}) {
  const zh=useLanguage()==='zh', t=useTranslate();
  const {choices,advice,zh:cn}=regionIdeas(region);
  const [days,setDays]=useState(()=>savedDays()[region.id]??[]);
  const [pick,setPick]=useState<number|undefined>(initialPick);
  const cover=[0,1,2,3].find(i=>!!images[region.id+i]);
  const id=isRegionId(region.id)?region.id:undefined;
  const proposal=id?recommendedPlan(id):undefined;
  const duration=proposal?regionalDuration(regionalDays(proposal).length,zh):region.stay;
  const prior=id?readRegionPlans()[id]:undefined;
  const today=useChinaDate();
  const visitDate=prior&&pick!==undefined?regionalDays(prior.plan).find(d=>d.picks.includes(pick))?.date:undefined;
  const data=id?regionalGuide(id).data:undefined;
  const hero=cover===undefined?undefined:images[region.id+cover];
  const guide=Object.values(cities).filter(city=>region.cities.includes(city.name));
  const [failed,setFailed]=useState(false);
  const change=(next:number[])=>{
    try{saveDays(region.id,next);setDays(next);setFailed(false)}catch{setFailed(true)}
  };
  const name=(i:number)=>zh?choices[i]!.chinese:choices[i]!.name;
  const label=(i:number)=>zh?'第 '+(i+1)+' 站':'Stop '+(i+1);
  const choice=pick===undefined?undefined:choices[pick];
  const info=choice&&pick!==undefined?visit(region.id,pick,choice.chinese):undefined;
  const closed=info&&fullyClosed(regionalNoticeId(info),visitDate??today);
  const picks=id&&days.length?recommendedPlan(id,days):undefined;
  const blocked=picks&&regionalDays(picks).some(d=>d.picks.some(i=>regionalClosure(picks.id+i,d.date)));
  const [map,maps]=useState(false);
  const [linkError,warn]=useState(false);
  const launch=(url:string)=>{warn(false);void openLink(url).catch(()=>warn(true))};
  const summary=[region.name+' · '+region.chinese,...days.map((n,i)=>label(i)+' · '+choices[n]!.name+' / '+choices[n]!.chinese+'\n'+visit(region.id,n,choices[n]!.chinese).pin+' · '+(zh?visit(region.id,n,choices[n]!.chinese).zh:visit(region.id,n,choices[n]!.chinese).en)),zh?cn:advice,region.signatureFood].join('\n');
  const selected = section && Object.hasOwn(regionSections, section) ? section : undefined;
  return <View style={common.stack}>
    {selected ? <GuideHeading name={region.name} title={regionSections[selected][0]} onBack={onBack}/> : <>
    <HeroHeader rawSubtitle title={region.name} subtitle={(zh?region.name:region.chinese)+' · '+duration} image={hero?.source}
      onBack={onBack} imageLabel={cover!==undefined?name(cover):region.name}
      actions={cover!==undefined?<IconButton round name="photo" label="Photo credits" onPress={()=>setPick(cover)}/>:undefined}/>
    <T raw>{t(region.description).match(/^[^.。]*[.。]?/)?.[0]}</T>
    {region.id === 'xz' && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
    {data&&<Panel style={{gap:12}}>
      <View style={{gap:4}}>
        <T raw kind="label">{prior?(zh?'已保存 · ':'Saved trip · ')+prior.plan.start:(zh?'推荐行程 · ':'Suggested route · ')+duration}</T>
        <T raw kind="heading">{zh?data.titleZh:data.title}</T>
      </View>
      <Button icon="calendar" style={{alignSelf:'stretch'}} onPress={()=>onJourney()}>{prior?(zh?'打开已保存的行程':'Open saved trip'):(zh?'查看每日行程':'See the day-by-day plan')}</Button>
    </Panel>}
    <T raw kind="heading" style={{marginTop:8}}>{zh?'选择想去的景点':'Pick your stops'}</T>
    <GroupedList>{choices.slice(0,4).map((item,i)=><ListRow key={item.name} icon={images[region.id+i]?undefined:(i===3?'landmark':'pin')} title={name(i)}
      leading={images[region.id+i]?<Image source={images[region.id+i]!.source} resizeMode="cover" style={{width:64,height:73,borderRadius:radius.small}}/>:undefined}
      subtitle={regionalClosure(region.id+i,today)?(zh?'暂时关闭':'Closed for now'):i === 3 ? (zh ? '室内备选' : 'Indoor alternative') : zh ? undefined : item.chinese}
      value={days.includes(i)?label(days.indexOf(i)):undefined} onPress={()=>setPick(i)}/>)}</GroupedList>
    <GroupedList>{sectionRows(regionSections).map(({key, title, icon}) =>
      <ListRow key={key} icon={icon} title={title} onPress={() => onSection(key)}/>)}</GroupedList>
    </>}
    {failed&&<T style={{color:palette.warning}}>{zh?'未能保存，请检查存储空间':'Could not save. Check device storage.'}</T>}
    {selected === 'Picks' && <>
    <Panel>
      <T raw>{zh?cn:advice}</T>
      <T raw kind="small">{zh?'选出想去的地方，再自动安排停留、换城与过夜。备选景点保存在本机。':'Choose places in the guide, then schedule visits, transfers and overnight stays. Your picks stay on this device.'}</T>
      {days.map((n,i)=><View key={n} style={common.row}>
        <Pressable accessibilityRole="button" style={{flex:1,minHeight:44}} onPress={()=>setPick(n)}><T raw kind="label">{label(i)}</T><T raw>{name(n)}</T></Pressable>
        {i>0&&<IconButton label={zh?'提前一站':'Move earlier'} name="left" onPress={()=>{const next=[...days];next.splice(i,1);next.splice(i-1,0,n);change(next)}}/>}
        <IconButton label={zh?'移除':'Remove stop'} name="close" onPress={()=>change(days.filter(v=>v!==n))}/>
      </View>)}
      {blocked&&<T raw kind="small">{zh?'所选景点中有暂时关闭的场馆，请先移除。':'Remove the closed stop before scheduling these visits.'}</T>}
      {picks&&!blocked&&<Button icon="calendar" onPress={()=>onJourney(picks)}>Schedule my picks</Button>}
      {!!days.length&&!blocked&&<Button mode="soft" icon="copy" onPress={()=>onCopy(summary)}>{zh?'复制双语路线':'Copy bilingual plan'}</Button>}
    </Panel>
      <T raw kind="small">{zh?'每天去哪、怎么走、住哪里、提前准备什么':'What to do each day, how to get around, where to stay and what to prepare'}</T>
      <Button mode="soft" icon="calendar" onPress={() => onJourney()}>{zh ? '查看每日行程' : 'See the day-by-day plan'}</Button>
    </>}
    {selected === 'Tips' && <>
      <T>{region.description}</T>
    <GroupedList>
      <ListRow title="Best season" icon="calendar" subtitle={region.bestSeason} />
      <ListRow title="Signature food" icon="food" subtitle={region.signatureFood} />
      <ListRow title="Travel tip" icon="help" subtitle={region.travelTip} />
    </GroupedList>
    </>}
    {selected === 'Cities' && <>
    {!!guide.length && <GroupedList>{guide.map(city=><ListRow icon="map" key={city.id} title={city.name}
      subtitle={zh?'城市攻略、住宿与自动排程':'City guide, hotels and trip planner'} onPress={()=>onCity(city.name)}/>)}</GroupedList>}
    {region.cities.some(name=>!guide.some(city=>city.name===name)) && <>
      <T kind="heading" style={{marginTop:8}}>Representative cities</T>
      <GroupedList>{region.cities.filter(name=>!guide.some(city=>city.name===name)).map(city=>
        <ListRow key={city} title={city} icon="explore" onPress={()=>onCity(city)}/>)}</GroupedList>
    </>}
    </>}
    {pick!==undefined&&info&&<Sheet title={name(pick)} detail={zh ? choices[pick]!.name : choices[pick]!.chinese} onClose={()=>{setPick(undefined);maps(false);warn(false)}}>
      <VisitNotices visits={[{id:regionalNoticeId(info),date:visitDate??today}]} openUrl={launch}/>
      <LocalMedia id={info.key} key={info.key}/>
      {!closed&&!days.includes(pick)&&<Button icon="plus" onPress={()=>{change([...days,pick]);setPick(undefined);maps(false)}}>{zh?'加入路线 · '+label(days.length):'Add as '+label(days.length)}</Button>}
      {!!info.partner && <Button icon="book" mode="soft" onPress={()=>{setPick(undefined);onPlace(info.partner!);}}>{zh?'完整景点攻略':'Open full sight guide'}</Button>}
      <T raw kind="card">{pick===3?(zh?'看展重点':'What to look for'):(zh?'怎么逛':'How to visit')}</T>
      <T raw>{zh?info.zh:info.en}</T>
      <T raw kind="small">{plans[info.type]![zh?1:0]}</T>
      <Button mode="plain" icon="external" onPress={()=>launch(locations[info.key as keyof typeof locations].url)}>{zh?'当地资料 · 出行前再核实':'Local guide · verify before travel'}</Button>
      <T raw kind="label">{zh?'建议地图搜索词 · 以票面地点为准':'Suggested map search · follow your ticket if different'}</T>
      <T raw selectable>{info.pin}</T>
      <View style={common.wrap}>
        <Button icon="map" mode="soft" onPress={()=>launch(amap(info.pin))}>{zh?'高德地图':'Amap (高德)'}</Button>
        <Button mode="plain" onPress={()=>maps(!map)}>{zh?'更多路线':'More directions'}</Button>
      </View>
      {map&&<Navigate address={info.pin} onClose={()=>maps(false)} openUrl={launch}
        from={days.indexOf(pick)>0?visit(region.id,days[days.indexOf(pick)-1]!,choices[days[days.indexOf(pick)-1]!]!.chinese).pin:undefined}/>}
      {linkError&&<T raw>{zh?'无法打开，请复制上方地址。':'Could not open. Copy the address above.'}</T>}

      {!closed&&pick===3&&!days.includes(3)&&days.map((n,i)=><Button key={n} mode="soft" onPress={()=>{change(days.map(v=>v===n?3:v));setPick(undefined)}}>{(zh?'替换':'Replace ')+label(i)+' · '+name(n)}</Button>)}
      <Button mode="soft" icon="translate" onPress={()=>{setPick(undefined);onShow(choices[pick]!.name,'请问去'+choices[pick]!.chinese+'怎么走？')}}>{zh?'出示中文问路卡':'Show directions card'}</Button>
      <Button mode="plain" icon="copy" onPress={()=>onCopy(choices[pick]!.chinese)}>{zh?'复制中文名称':'Copy Chinese name'}</Button>
      <Gallery tag={related[info.key]??info.key} query={choices[pick]!.chinese+' '+region.name}/>
    </Sheet>}
  </View>;
}
