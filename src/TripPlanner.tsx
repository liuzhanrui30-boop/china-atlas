import {sightTitle} from './sightTitle';
import {useLayoutEffect, useMemo, useRef, useState, type RefObject} from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import {cities, type Place} from './catalog';
import {DiscoverPhoto} from './DiscoverPhoto';
import {useLanguage,useTranslate} from './language';
import {advance, backStep, begin, canAdvance, chooseCities, editLine, preferences, questions, remember,
  resume, scope, type Answers, type Entry, type Flow} from './planFlow';
import {chinaDate, preferencesError, resolvePins, tripRoute, type Preferences, type Trip} from './planner';
import {CityQuiz, PlanCities} from './PlanCities';
import {PlanDates} from './PlanDates';
import {DayChoices, Logistics, MustSee, Travellers} from './PlanOptions';
import {documentReason,numberWarning} from './backupText';
import {PlanReview, PricePreview} from './PlanReview';
import {planHistory, type PlanNavigation} from './planHistory';
import {Button, common, IconButton, palette, radius, size, T} from './ui';

type Props = {
  entry:Entry; saved?:Trip; catalog:Place[]; favorites:string[]; toTop:()=>void;
  onBack:()=>void; navigation:RefObject<PlanNavigation|undefined>;
  onBuild:(p:Preferences,pins:string[])=>boolean|undefined;
};
const headings = [
  ['Where do you want to go?','想去哪里？'],
  ['When are you going?','什么时候出发？'],
  ['Who is travelling?','和谁一起去？'],
  ['How do you like to travel?','想怎样安排每天的行程？'],
  ['Where will you stay and how will you travel?','住宿与交通怎么安排？'],
  ['What do you want to see?','有哪些必去景点？'],
  ['Review your trip','确认行程'],
] as const;

export function Planner({entry,saved,catalog,favorites,onBack,navigation,toTop,onBuild}:Props) {
  const zh=useLanguage()==='zh', t=useTranslate(), today=chinaDate();
  const editing=!!saved;
  const [pending,offer]=useState(()=>resume(entry));
  const key=useRef(scope(entry));
  const [flow,setFlow]=useState(()=>begin(entry,saved));
  const initial=useRef(flow);
  const [failed,warn]=useState(false);
  const {answers:a,step,quiz,beforeEdit}=flow;
  const route=!!flow.routeId, review=step===7;
  const form=useMemo(()=>preferences(a,today),[a,today]);
  const fit=useMemo(()=>review && form ? resolvePins(form,a.pins,catalog) : {missing:[]},[review,form,a.pins,catalog]);
  const persist=(value?:Flow)=>{
    if(editing)return;
    try {remember(key.current,value);warn(false)} catch {warn(true)}
  };
  const display=(next:Flow)=>{
    offer(undefined);
    setFlow(next);
    // Start again clears a draft even when the entry supplied a city or route.
    if(next!==initial.current) persist(next);
  };
  const web=useRef<ReturnType<typeof planHistory>|undefined>(undefined);
  const go=(next:Flow)=>web.current ? web.current.navigate(next) : display(next);
  const change=(answers:Answers)=>go(route&&answers.days!==a.days?
    {answers,step:7}:{...flow,answers});
  const back=()=>{
    if(web.current) return web.current.back();
    const previous=pending ? undefined : backStep(flow,editing);
    if(previous) go(previous);
    else onBack();
  };
  const position=pending ? 'resume' : quiz ? 'quiz-'+quiz.question : 'step-'+step;
  useLayoutEffect(()=>{toTop()},[position]);
  useLayoutEffect(()=>{
    navigation.current=web.current ?? {back};
    return ()=>{navigation.current=undefined};
  });
  useLayoutEffect(()=>{
    if (Platform.OS!=='web' || typeof window==='undefined') return;
    const controller=planHistory(history,location.pathname+location.search,editing,display,onBack);
    navigation.current=web.current=controller;
    if (!pending) controller.navigate(flow,false);
    return ()=>{web.current=undefined};
  },[]);

  const title=pending ? zh?'继续上次的规划？':'Finish your plan?' : quiz ?
    questions[quiz.question as 0|1|2]?.[0][zh?1:0] ?? (zh?'想去哪些城市？':'Which cities sound good?') :
    headings[step-1]![zh?1:0];
  const total=quiz?3:route?2:6;
  const current=quiz?Math.min(quiz.question+1,3):route?step-1:step;
  const progress=zh?'第 '+current+' 步，共 '+total+' 步':current+' of '+total;
  const blocked=(step===5||review)&&!!(documentReason(a.arrivalPoint??'')||documentReason(a.departurePoint??''));
  const ready=canAdvance(flow,today,editing) && !fit.missing.length && !blocked;
  const finish=(value:Answers)=>{
    const p=preferences(value,today);
    if (!p || preferencesError(p) || !editing && p.start<today) return;
    if (onBuild(p,value.pins)) persist();
  };
  const submit=(skip=false)=>{
    const next=advance(flow,skip);
    if (review || route && step===3 && !skip && !beforeEdit) finish(next.answers);
    else go(next);
  };
  const action=review ? editing ? t('Rebuild itinerary') : zh?'创建行程':'Create my trip' :
    beforeEdit ? zh?'完成':'Done' : route && step===3 ? zh?'创建行程':'Create my trip' :
    step===6 ? zh?'查看行程摘要':'Review trip' : zh?'下一步':'Next';
  const main={answers:a,change};
  return <View style={s.page} testID={'plan-'+position}>
    <View style={[common.row,{justifyContent:'space-between'}]}>
      <IconButton name="back" label="Back" onPress={back}/>
      {!pending && !review && <View style={{flex:1,gap:6}}>
        <T raw kind="label">{progress}</T>
        <View style={{flexDirection:'row',gap:4}}>
          {Array.from({length:total},(_,i)=><View key={i} style={[s.progress,{backgroundColor:i<current?palette.accent:palette.track}]}/>)}
        </View>
      </View>}
      {!pending && step>=3 && !review && <Button mode="plain" onPress={()=>submit(true)}>{zh?'跳过':'Skip'}</Button>}
    </View>
    <View accessibilityLiveRegion="polite">
      <T raw kind="title" style={{fontSize:size.large,lineHeight:34}}>{title}</T>
    </View>
    {failed && <T raw style={{color:palette.warning}}>{zh?'无法在本机保存进度。':'Couldn’t save your progress on this device.'}</T>}
    {pending ? <>
      <T raw>{zh?'本机有一份行程草稿。':'You have a trip draft on this device.'}</T>
      <Button style={s.main} onPress={()=>{key.current=pending.key;go(pending.flow)}}>
        {zh?'继续规划':'Continue your plan'}
      </Button>
      <Button style={{alignSelf:'center'}} mode="plain" onPress={()=>{
        key.current=pending.key;persist();key.current=scope(entry);go(initial.current);
      }}>{zh?'重新开始':'Start again'}</Button>
    </> : quiz ? <CityQuiz quiz={quiz} change={next=>go({...flow,quiz:next})}
      pick={ids=>go({...flow,quiz:undefined,answers:chooseCities(a,ids,catalog)})}/> : <>
      {route && <View style={common.row}>
        <DiscoverPhoto cover={{city:a.cities[0]!}} style={{width:64,height:64,borderRadius:radius.image}}/>
        <View style={{flex:1,gap:2}}>
          <T raw kind="card">{(form?tripRoute(form):a.cities).map(id=>t(cities[id].name)).join(' → ')}</T>
          <T raw kind="small">{a.days}{zh?' 天 · 按这条路线规划':' days · Plan with this route'}</T>
        </View>
      </View>}
      {step===1 && <PlanCities {...main} catalog={catalog} place={entry.place} help={()=>go({...flow,quiz:{question:0,choices:[]}})}/>}
      {step===2 && <PlanDates {...main} {...{editing,today,route}}/>}
      {step===3 && <Travellers {...main}/>}
      {step===4 && <>
        <DayChoices {...main}/>
        {!!a.excluded?.length && <View style={common.wrap}>{catalog.filter(p=>a.excluded!.includes(p.id)).map(place=>
          <Button key={place.id} mode="soft" onPress={()=>change({...a,excluded:a.excluded?.filter(id=>id!==place.id)})}>
            {t(sightTitle(place.name))+' ×'}
          </Button>)}</View>}
      </>}
      {step===5 && <Logistics {...main}/>}
      {step===6 && form && <MustSee {...main} {...{form,catalog,favorites}}/>}
      {review && form && <PlanReview {...main} {...{form,catalog,today,editing,fit,route}} pins={a.pins} edit={line=>go(editLine(flow,line))}/>}
      {route && step===3 && form && !preferencesError(form) && <PricePreview {...{form,catalog}} pins={a.pins}
        apply={p=>change({...a,days:p.days,allocation:p.allocation})} review={()=>go(editLine(flow,2))}/>}
      {blocked&&<T raw kind="small">{numberWarning(zh)}</T>}
      <Button style={s.main} disabled={!ready} onPress={()=>submit()}>{action}</Button>
    </>}
  </View>;
}

const s=StyleSheet.create({
  page:{gap:16,maxWidth:640,width:'100%',alignSelf:'center'},
  progress:{flex:1,height:4,borderRadius:radius.round},
  main:{alignSelf:'stretch',minHeight:52},
});
