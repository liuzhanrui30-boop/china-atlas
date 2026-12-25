import {playHeaders} from './providerAccess';
import {providers as currentProviders} from './providerChoice';
import {mark,order} from './motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {DraftStrip} from './DraftStrip';
import {areaStops,cityStops,draftChanges} from './draftStops';
import {tripRange} from './dates';
import {changeSummary} from './regionChoices';
import {Report} from './Report';
import {tripContext,proposalSchema} from './helperTrip';
import {hubTitle,type TripSource} from './tripHub';
import {changeRecord,proposalState,revision} from './helperApply';
import {ProposalCard} from './ProposalCard';
import {HelperConsent} from './HelperConsent';
import {agreed,providerHeaders} from './consentStore';
import {hasPendingRequest,meteredRequest} from './meteredRequest';
import {diagnosticHint} from './diagnostics';
import {useHelperStatus} from './helperStatus';
import {Membership} from './Membership';
import {validRegionPreferences,regionalDays,type RegionalPreferences} from './regionPlan';
import {VerifiedMethods,useMethods,canSignIn,signInPause,signInRetry} from './AssistantAccess';
import {images} from './regionMedia';
import { ToolGlyph } from './TravelArt';
import { Image, useWindowDimensions, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { plannerAccess, useAccount, forgetSync } from './account';
import { z } from 'zod';
import { cities, cityIds, type Place } from './catalog';
import { useLanguage, useTranslate } from './language';
import { groupLabel } from './CostSummary';
import {DraftPreview} from './DraftPreview';
import type {Trip} from './planner';
import { emptyChat, makePlan, planSchema, type ChatLine, type ChatSession } from './agent';
import type { GuideTopic } from './essentials';
import { isKnowId, knowIndex, type KnowId } from './knowHowIndex';
import { topicGuide } from './topicGuide';
import { Button, common, depth, Icon, palette, Panel, Sheet, T } from './ui';

import { planURL as endpoint } from './endpoints';
import {AssistantTools,type OnDevice} from './AssistantTools';
import {quickRequest,type QuickRequest} from './quickRequest';
import {answerScroll} from './answerScroll';
import {privateQuestion} from './privacy';
import {limitResponse} from './planLimits';
const replySchema = z.strictObject({regional:z.custom<RegionalPreferences>(validRegionPreferences).optional(),content:z.string().trim().min(1).max(4800), draft:planSchema.optional(),
  proposal:proposalSchema.optional(),rejected:z.literal(true).optional(),topics:z.array(z.string().max(40)).max(24).optional()})
  .refine(r=>[r.draft,r.regional,r.proposal].filter(Boolean).length<=1);

function DraftMessage({value,active}:{value:string;active:boolean}){
  const [full,show]=useState(false);
  const zh=useLanguage()==='zh';
  const lines=value.split('\n').filter(Boolean);
  const collapse=active&&(value.length>(zh?115:215)||lines.length>4);
  const small=useWindowDimensions().height<720;
  const summary=lines.filter((v,i)=>!i||/^(?:Check opening on|核实开放安排|This estimate counts|本次预估|Child and senior|各地儿童|I used the next|已按中国)/i.test(v)).join('\n');
  return <>
    <T raw selectable numberOfLines={collapse&&!full?small?2:4:undefined} style={{color:palette.ink,fontSize:16,lineHeight:24}}>
      {collapse&&!full?summary:value}
    </T>
    {collapse&&<Pressable accessibilityRole="button" accessibilityState={{expanded:full}} aria-expanded={full}
      onPress={()=>show(!full)} style={[common.row,{gap:8,alignSelf:'flex-start',minHeight:44}]}>
      <T raw kind="label">{full?(zh?'收起':'Show less'):(zh?'展开完整建议':'Read all advice')}</T>
      <Icon name={full?'up':'down'} size={15}/>
    </Pressable>}
  </>;
}

export function AIPlanner({ onReplace,device,onCopy,openUrl,onFind,initialText, onText, onAccount, catalog, onRegional, onSave, onCity, session, update, onGuide }: {
  onReplace:(item:TripSource,expected:number)=>boolean;
  device:OnDevice;onFind:()=>void;initialText:string;onText:(text:string)=>void;onAccount:()=>void; catalog: Place[]; onSave: (trip:Trip)=>void;
  onRegional:(plan:RegionalPreferences,date?:string)=>void;
  openUrl:(url:string)=>void;onCopy:(value:string)=>void;
  session: ChatSession; update: (next:ChatSession)=>void;
  onCity:(name:string)=>void; onGuide:(key:KnowId)=>void;
}) {
  const {width,fontScale}=useWindowDimensions();
  const narrow=width<365||fontScale>1.19;
  const wide=width>=720;
  const language=useLanguage();
  const zh=language==='zh';
  const t=useTranslate();
  const copy=(en:string,cn:string)=>zh?cn:en;
  // Keep an unsent question in memory across tab changes, including while a request is pending.
  const [text,showText]=useState(initialText);
  const composer=useRef<ComponentRef<typeof TextInput>>(null);
  const [inputHeight,resizeInput]=useState<number>();
  const [short,setShort]=useState(false);
  const inputLines=Platform.OS==='ios'&&fontScale>1.3?(short?1:2):4;
  const maxInputHeight=Math.ceil(inputLines*22*fontScale)+22;
  // Measure the full text after wrapping, restoring a draft or rotating.
  // A textarea must be allowed to shrink before reading its scroll height.
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||!composer.current)return;
    const field=composer.current as unknown as HTMLTextAreaElement;
    field.style.height='auto';
    field.style.height=field.scrollHeight+'px';
  },[text,width,fontScale]);
  const setText=(value:string)=>{showText(value);onText(value)};
  const {status,lost,checking,refresh,retrySignIn,disconnected,providers}=useHelperStatus();
  const recipients=providers?.helper,hidden=recipients?.length===0;
  const methods=useMethods(status);
  const canLogin=canSignIn(methods);
  const verified=!!status?.signedIn&&status.identityVerified;
  const open=!hidden&&!providers?.questionsClosed&&!!status?.enabled&&(canLogin||verified&&(status.signInPaused||Object.values(status.signIn).some(Boolean)));
  // A refusal can arrive before a status read sees the fifth answer from
  // another device. A lost-answer credit requires a fresh balance.
  const [freeUsed,markUsed]=useState(false);
  const showPlans=!!status&&(status.billing??status.playBilling)&&open;
  const wall=open&&verified&&!status.member&&(freeUsed||status.freeQuestionsLeft===0);
  const [busy,setBusy]=useState(false);
  const [initialDay,setInitialDay]=useState(0);
  const [sheet,setSheet]=useState<'permission'|'login'|'membership'|'reset'|'schedule'>();
  const [quick,request]=useState<QuickRequest>();
  useEffect(()=>request(undefined),[device.row?.key]);
  const showLocal=(intent:QuickRequest)=>{
    const {kind}=intent;
    if(kind==='currency'||kind==='translate'||kind==='help'||kind==='prepare'&&device.row){
      request(undefined);device.launch(kind);
    }else request(intent);
  };
  const [pendingText,setPendingText]=useState('');
  const [error,setError]=useState('');
  const answerFailure=copy('Couldn’t get an answer. Your trip is unchanged. Try again.','暂时没有收到回答。行程未变，请重试。');
  const hint=(retrySignIn||error===answerFailure)?diagnosticHint(zh):'';
  const [links,setLinks]=useState<string[]>([]);
  const pending=useRef<AbortController|null>(null);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const {lines,draft,regional}=session;
  const regionDays=regional?regionalDays(regional):[];
  const changes=regional&&session.previousRegion?changeSummary(session.previousRegion,regional,zh):
    draft&&session.undo?draftChanges(session.undo,draft,language):[];
  const {snapshot:account,expired}=useAccount();
  const row=!draft&&!regional&&!session.detached?device.row:undefined;
  const attached=row&&{key:row.key,updated:row.updated};
  const stale=!!session.source&&(row?.key!==session.source.key||row.updated!==session.source.updated);
  const currentKey=useRef(session.source?.key??device.row?.key);
  useEffect(()=>{
    if(currentKey.current===device.row?.key)return;
    currentKey.current=device.row?.key;
    pending.current?.abort();pending.current=null;setBusy(false);
    setSheet(undefined);setLinks([]);setError('');setText('');update(emptyChat);
  },[device.row?.key]);
  const itinerary=useMemo(()=>{
    try { return draft ? makePlan(draft,catalog) : undefined; } catch { return undefined; }
  },[draft,catalog]);
  const journeyDays=itinerary?.days??regionDays;
  const party=regional?.people??draft?.people??1;
  const stops=useMemo(()=>itinerary?cityStops(itinerary,language):regional?areaStops(regional,language):[],[itinerary,regional,language]);
  const localOnly=hidden||lost||!open;
  const examplesHeading=localOnly&&row?copy('About this trip','关于这趟行程'):
    localOnly?copy('Travel tools','旅行工具'):
    regional?copy('Ask about this trip','问问这趟行程'):copy('Try asking','可以这样问');
  const examples=localOnly?(row?[
    copy('Where is my hotel?','我的酒店在哪里？'),
    copy('When is my next train?','我的下一班火车'),
    copy('How much have I spent?','我花了多少钱？')
  ]:[
    copy('Station finder','车站查询'),copy('Currency converter','货币换算'),copy('Translate','翻译')
  ]):row?[
    copy('What’s on my first day?','第一天怎么安排？'),
    copy('Make it more relaxed','安排轻松一点'),
    copy('How can I pay in China?','在中国旅行怎么支付？')
  ]:[
    copy('6 days in Yunnan for two adults','两个人去云南玩六天'),
    copy('How can I pay in China?','在中国旅行怎么支付？'),
    copy('4 days in Chengdu for pandas and food','成都四天，想看熊猫和吃美食'),
  ];
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
  const viewport=useRef(0),latest=useRef(0),contentHeight=useRef(0);
  const requestRow=useRef<{line:ChatLine;top:number}>(undefined);
  const proposal=row&&!stale?session.proposal:undefined;
  const card=useRef<{proposal:ChatSession['proposal'];top:number;height:number}>(undefined);
  const frame=useRef<number>(undefined);
  useEffect(()=>()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current)},[]);
  function goBottom(){
    if(frame.current!==undefined)cancelAnimationFrame(frame.current);
    frame.current=requestAnimationFrame(()=>{
      frame.current=undefined;
      const request=requestRow.current;
      const question=request&&request.line===lines.at(-2)?request.top:undefined;
      const box=proposal&&card.current?.proposal===proposal?card.current:undefined;
      const top=answerScroll(viewport.current,contentHeight.current,latest.current,question,!!(busy||error||lost),box);
      scroll.current?.scrollTo({y:top,animated:false});
    });
  }
  useEffect(()=>{if(lines.length)goBottom();},[lines,busy,error,lost]);
  function apply(){
    if(!row||!session.source||!session.proposal||busy)return;
    try{
      const applied=changeRecord(row,session.source,session.proposal);
      if(!onReplace(applied.after,row.updated))throw Error('changed');
      update({...session,applied,proposal:undefined,source:{key:row.key,updated:applied.updated}});
      setError('');
    }catch{setError(copy('Couldn’t save this change. Check the trip and try again.','调整未保存，请核对行程后重试。'))}
  }
  function undoApplied(){
    const previous=session.applied;
    if(!previous||previous.key!==row?.key||!onReplace(previous.before,previous.updated)){
      setError(copy('The trip changed. Undo would replace a newer edit.','行程已有新的修改，无法撤销。'));return;
    }
    update({...session,applied:undefined,proposal:undefined,source:{key:previous.key,updated:revision(previous.before)}});
    setError('');
  }
  const onDevice=(value:string)=>quickRequest(value,!hidden&&(!!draft||!!regional||!!session.proposal));
  const canSubmit=!!text.trim()&&((open&&!lost&&(!wall||showPlans||hasPendingRequest()))||!!onDevice(text.trim()));
  async function send(raw:string) {
    const q=raw.trim();
    if(!q || busy || pending.current) return;
    const local=onDevice(q);
    if(local){
      setSheet(undefined);setError('');setText('');setPendingText('');showLocal(local);
      return;
    }
    setText(raw);
    if(lost||!status)return;
    if(!open)return;
    const token=plannerAccess(endpoint);
    if(!verified||!token){if(canLogin)setSheet('login');return}
    if(wall&&!hasPendingRequest()){if(showPlans)setSheet('membership');return}
    if(!agreed(recipients,'helper')){setPendingText(raw);setSheet('permission');return}
    if(privateQuestion(q)||lines.slice(-10).some(line=>privateQuestion(line.content))){
      setSheet(undefined);setText(raw);
      setError(copy('Remove private details or start a new chat before sending.','请删除隐私信息或开启新对话后再发送。'));
      return;
    }
    const user:ChatLine={role:'user',content:q};
    const controller=new AbortController();
    pending.current=controller;setBusy(true);setError('');showText('');setPendingText(raw);setSheet(undefined);
    const timeout=setTimeout(()=>controller.abort(),60000);
    try {
      const messages=[...lines.slice(-10).map(({role,content})=>({role,content})),user];
      while(messages.reduce((n,m)=>n+m.content.length,0)>18000)messages.splice(0,2);
      if(regional&&!validRegionPreferences(regional))throw Error('Invalid regional trip');
      const route=draft&&planSchema.parse(draft);
      if(route)route.details=route.details.map(({day,stops,startTime})=>({day,stops,startTime}));
      const context=tripContext(row,{...session,source:session.source??attached},q);
      if(context?.stale){
        setText(raw);setError(copy('The saved trip changed. Start a new chat to use it.','已保存的行程有变化，请开启新对话。'));return;
      }
      const payload=context?{trip:context.trip}:{draft:route,regionalSupport:true,regional};
      const grant=recipients?providerHeaders(recipients):{};
      const headers={'Content-Type':'application/json',...await playHeaders(),...grant};
      const sent=await meteredRequest(fetch,endpoint,token,{language,messages,...payload,token},
        {referrerPolicy:'no-referrer',method:'POST',signal:controller.signal,credentials:'omit',redirect:'error',
          headers},
        ()=>pending.current===controller&&token===plannerAccess(endpoint)&&providers===currentProviders()&&agreed(recipients,'helper')&&
          (!recipients||grant['X-Atlas-Providers']===providerHeaders(recipients)['X-Atlas-Providers']),wall);
      if(!sent){if(wall){setText(raw);if(showPlans)setSheet('membership')}return}
      const {response}=sent;
      if(pending.current!==controller||token!==plannerAccess(endpoint))return;
      if(response.status===401){setText(raw);await forgetSync(true);return}
      if(response.status===429||response.status===403||response.status===409){
        const reason=await response.json().catch(()=>null);
        if(response.status===403&&reason?.code==='provider_changed'){
          setText(raw);await refresh();return;
        }
        if(response.status===403&&reason?.code!=='sign_in_required')throw Error('network');
        if(pending.current===controller){
          const code=status.member&&reason?.code==='free_limit'?'busy':reason?.code;
          setText(raw);
          if(code==='free_limit'){
            markUsed(true);
            if(showPlans)setSheet('membership');
          }else setError(limitResponse(code,language,response.status===409?'question':undefined).error);
          if(code==='reply_lost'&&!status.member){
            markUsed(false);
            await refresh();
          }
          // A rate-limited status request must not turn "busy" into "no connection".
          if(code==='sign_in_required')void refresh();
        }
        return;
      }
      if(response.status===503)void refresh();
      if(!response.ok)throw Error('network');
      const answer=replySchema.parse(sent.data);
      if(answer.proposal&&answer.proposal.trip.kind!==context?.trip.kind||context&&(answer.draft||answer.regional))throw Error('Unexpected proposal');
      if((answer.draft&&regional)||(answer.regional&&(draft||regional&&answer.regional.id!==regional.id)))throw Error('Unexpected route type');
      if(controller.signal.aborted||token!==plannerAccess(endpoint))return;
      if(answer.draft) makePlan(answer.draft,catalog);
      setLinks([...new Set((answer.topics??[]).map(id=>Object.hasOwn(topicGuide,id)?topicGuide[id as GuideTopic]:id))].slice(0,3));
      const prior=lines.slice(-38);
      const previewAt=answer.regional||answer.draft?prior.length+1:
        session.previewAt===undefined?undefined:session.previewAt-(lines.length-prior.length);
      update({...session,previewAt,source:context?.source,...proposalState(session,answer),applied:answer.proposal?undefined:session.applied,
        lines:[...prior,user,{role:'assistant',content:answer.content}],
        ...(answer.regional?{regional:answer.regional,previousRegion:regional,saved:false}:{}),
        ...(answer.draft?{draft:answer.draft,undo:draft,saved:false}:{})});
      onText('');
      const next=await refresh();
      if(pending.current===controller&&token===plannerAccess(endpoint)&&!status.member&&status.freeQuestionsLeft>0&&
        next?.identityVerified&&(next.billing??next.playBilling)&&!next.member&&next.freeQuestionsLeft===0)setSheet('membership');
    } catch(e) {
      if(pending.current!==controller) return;
      setText(raw);
      if(e instanceof TypeError){disconnected();return}
      setError(answerFailure);
    } finally {
      clearTimeout(timeout);
      if(pending.current===controller){pending.current=null;setBusy(false);}
    }
  }
  function cancel(){
    pending.current?.abort();pending.current=null;setBusy(false);setText(pendingText);
  }
  function save() {
    if(!itinerary || session.saved) return;
    update({...session,saved:true});setSheet(undefined);onSave(itinerary);
  }
  const openPlan=(day?:number)=>{
    if(regional)return onRegional(regional,day===undefined?undefined:regionDays[day]?.date);
    setInitialDay(day??0);setSheet('schedule');
  };
  const applyEdit=(next:NonNullable<ChatSession['draft']>,content:string)=>{
    const trimmed=lines.slice(-38);
    update({...session,draft:next,undo:draft,saved:false,previewAt:trimmed.length,
      lines:[...trimmed,{role:'assistant',content}]});
    setLinks([]);setError('');
  };
  const undoable=!!(regional&&session.previousRegion||itinerary&&session.undo);
  const undo=()=>{
    const trimmed=lines.slice(-38);
    update({...session,draft:session.undo,regional:session.previousRegion,undo:undefined,previousRegion:undefined,saved:false,
      previewAt:trimmed.length,lines:[...trimmed,{role:'assistant',content:copy('Previous draft restored.','已恢复上一版草稿。')}]});
    setLinks([]);setError('');
  };
  // Let long text and the keyboard share the scrollable area. Only the composer
  // stays pinned when the available phone window becomes short.
  const flexible=Platform.OS!=='web'&&(short||fontScale>1.3);
  const scrollNotes=Platform.OS==='ios'&&flexible;
  if(hidden)return <View style={styles.main}>
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS==='ios'} contentContainerStyle={{gap:12,paddingVertical:16}}>
      <T raw kind="heading">{copy('Travel tools','旅行工具')}</T>
      <TextInput accessibilityLabel={copy('Search travel tools','查找旅行工具')} value={text} onChangeText={setText}
        style={common.input} placeholder={copy('Find a station or check your trip','查车站或行程')} placeholderTextColor={palette.muted}
        onSubmitEditing={()=>void send(text)}/>
      <Button disabled={!onDevice(text.trim())} onPress={()=>void send(text)}>{copy('Look up','查询')}</Button>
      {examples.map(item=><Button key={item} mode="row" onPress={()=>void send(item)}>{item}</Button>)}
      <Button mode="soft" onPress={()=>showLocal({kind:'tools'})}>{copy('More tools','更多工具')}</Button>
    </ScrollView>
    {!!quick&&<AssistantTools request={quick} device={device} catalog={catalog}
      onClose={()=>request(undefined)} onPick={kind=>showLocal({kind})}/>}
  </View>;
  const header=<View style={{gap:4,paddingBottom:row&&!flexible?8:0}}>
    <View style={[common.row,{paddingVertical:4,gap:8,flexWrap:'wrap'}]}>
      <Icon name="message" size={24} color={palette.accent}/>
      <T raw kind={lines.length?'card':'heading'} style={{flexGrow:1}}>{providers?.questionsClosed?copy('Travel tools','旅行工具'):copy('Helper','小助手')}</T>
      {lines.length?<Button disabled={busy} mode="plain" icon="plus" onPress={()=>setSheet('reset')}>{copy('New chat','新对话')}</Button>:
        <Button mode="plain" onPress={onFind}>{copy('Browse routes','看精选路线')}</Button>}
    </View>
    {row&&<Pressable accessibilityRole="button" accessibilityLabel={copy('Remove trip','移除行程')} disabled={busy}
      onPress={()=>{update({lines:[],detached:true});setLinks([]);setError('')}} style={[common.row,{minHeight:44,
        gap:8,borderRadius:22,backgroundColor:palette.pale,paddingHorizontal:12,alignSelf:'flex-start',maxWidth:'100%'}]}>
      <Icon name="calendar" size={16}/><T raw style={{flexShrink:1}}>{hubTitle(row,zh,t)}</T>
      <Icon name="close" size={16}/>
    </Pressable>}
    {session.detached&&device.row&&!draft&&!regional&&<Button mode="plain" disabled={busy} icon="plus"
      onPress={()=>{update(emptyChat);setLinks([]);setError('')}}>{copy('Attach trip','附上行程')}</Button>}
  </View>;
  const summary=journeyDays.length>0&&<View style={[styles.draft,{paddingRight:12}]}>
        <View style={[common.row,{minHeight:49,gap:12},flexible&&{flexWrap:'wrap'}]}>
          <View style={flexible?{width:'100%',gap:2}:{flex:1,gap:2}}>
            <T raw style={{fontWeight:'600',color:palette.ink,fontSize:15,letterSpacing:-.2,lineHeight:19}}>
              {journeyDays.length}{copy(journeyDays.length===1?' day':' days',' 天')} · {groupLabel(party,zh)}
            </T>
            <T raw kind="small">{tripRange(journeyDays[0]!.date,journeyDays.at(-1)!.date,language)}</T>
          </View>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={regional?copy('Preview regional itinerary','预览地区行程'):copy('Preview itinerary','预览行程')}
            onPress={()=>openPlan()} style={({pressed})=>[common.row,{gap:4,minHeight:44,paddingHorizontal:narrow?12:16,borderRadius:22,
              backgroundColor:palette.accentFill,opacity:busy?.56:pressed?.8:1}]}>
            <T raw kind="label" style={{color:palette.onPhoto,fontSize:15}}>{copy('View plan','看行程表')}</T>
            <Icon name="right" color={palette.onPhoto} size={16}/>
          </Pressable>
        </View>
        {undoable&&<View style={[common.row,{justifyContent:'space-between',gap:3,borderTopWidth:1,borderColor:palette.separator,marginTop:4},flexible&&{flexDirection:'column',alignItems:'flex-start'}]}>
          <T raw kind="small" style={flexible?undefined:{flex:1}}>{changes.slice(0,narrow?1:2).join(' · ')}</T>
          <Button mode="plain" disabled={busy} onPress={undo}>{copy('Undo change','撤销修改')}</Button>
        </View>}
      </View>;
  const allowance=<>
      {wall&&!lost&&<View style={[common.row,{justifyContent:'center',flexWrap:'wrap'}]}>
        <T raw kind="small">{copy('Free questions used','免费提问次数已用完')}</T>
        {showPlans&&<Button mode="plain" onPress={()=>setSheet('membership')}>{copy('Membership','会员')}</Button>}
      </View>}
      {open&&verified&&!status.member&&!wall&&status.freeQuestionsLeft>0&&status.freeQuestionsLeft<=2&&!lost&&<T raw kind="small" style={{textAlign:'center',marginBottom:4}}>
        {zh?'还可免费提问 '+status.freeQuestionsLeft+' 次':status.freeQuestionsLeft+(status.freeQuestionsLeft===1?' free question left':' free questions left')}
      </T>}
  </>;
  const reminder=open&&verified&&<T raw kind="small" style={{marginTop:8,textAlign:'center'}}>{copy('AI-generated answers can be wrong. Check tickets and opening hours.','回答由 AI 生成，可能有误。请核对门票和开放时间。')}</T>;
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={styles.main} onLayout={Platform.OS!=='web'?e=>setShort(e.nativeEvent.layout.height<460):undefined}>
      {!flexible&&header}
      <ScrollView ref={scroll} keyboardDismissMode={Platform.OS==='ios'?'interactive':undefined} testID="helper-conversation" onLayout={e=>{
        viewport.current=e.nativeEvent.layout.height;
        if(proposal)goBottom();
      }}
        onContentSizeChange={(_,h)=>{contentHeight.current=h;if(lines.length)goBottom()}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        style={{flex:1,marginHorizontal:-12}} contentContainerStyle={{gap:12,paddingHorizontal:12,paddingVertical:16}}>
        {flexible&&header}
        {!lines.length&&!busy&&<View style={{gap:12}}>
          {(!providers?.questionsClosed||row)&&<T raw kind="card">{examplesHeading}</T>}
          <Panel style={{gap:0,padding:0,overflow:'hidden'}}>
            {(regional&&!localOnly?[copy('Where should we stay?','住哪里？'),copy('How much will it cost?','预算多少？'),copy('Add a free day','加一天自由活动')]:examples).map((item,i)=>
              <Pressable accessibilityRole="button" accessibilityLabel={item} key={item} onPress={()=>localOnly?void send(item):setText(item)}
                style={({pressed})=>[styles.row,pressed&&{backgroundColor:palette.pale}]}>
                {localOnly?<ToolGlyph icon={row?(i===0?'bed':i===1?'train':'wallet'):(i===0?'train':i===1?'wallet':'translate')} size={36}/>:
                  !row&&!regional&&i!==1?<Image source={i===0?images.yn0!.source:require('../assets/sights/panda-base.jpg')} style={{width:44,height:44,borderRadius:16}}/>:
                  <ToolGlyph icon={regional?i===0?'bed':i===1?'wallet':'calendar':i===0?'calendar':i===1&&row?'walk':'wallet'} size={36}/>}
                <View style={[common.row,{flex:1,paddingRight:12,minHeight:60,paddingVertical:8},i>0&&{borderTopWidth:1,borderColor:palette.separator}]}>
                  <T raw style={{flex:1,color:palette.ink,lineHeight:22}}>{item}</T>
                  <Icon name="chevron" size={16} color={palette.muted}/>
                </View>
              </Pressable>)}
          </Panel>
        </View>}
        {lost?null:status?.signInPaused&&!verified?<T raw>{signInPause(zh)}</T>:status&&!open?<T raw>{copy('Questions aren’t open yet. Your trip and guides are available offline.','提问暂未开放，行程和攻略仍可使用。')}</T>:
          status&&!verified&&canLogin?<View style={{gap:8}}>
            <Button style={{alignSelf:wide?'center':'stretch'}} onPress={()=>setSheet('login')}>{copy('Sign in to ask','登录后提问')}</Button>
            <T raw kind="small" style={{textAlign:'center'}}>{expired?copy('Sign in again. Your trips are saved on this device.','请重新登录。行程仍保存在本机。'):showPlans?copy('5 free questions, then membership','免费提问 5 次，之后需开通会员'):copy('5 free questions','免费提问 5 次')}</T>
          </View>:null}
        {lines.map((line,i)=><View key={i} {...mark(i>=lines.length-2&&'rise')} style={{gap:4}}
          onLayout={i===lines.length-1?e=>{latest.current=e.nativeEvent.layout.y;goBottom()}:
            i===lines.length-2&&line.role==='user'?e=>{requestRow.current={line,top:e.nativeEvent.layout.y};goBottom()}:undefined}>
          <View style={line.role==='user'?styles.user:styles.answer}>
            {line.role==='user'?<T raw selectable style={{color:palette.onPhoto,fontSize:16,lineHeight:24}}>{line.content}</T>:
              <DraftMessage value={line.content} active={session.previewAt===i&&stops.length>0}/>}
          </View>
          {line.role==='assistant'&&<Report key={line.content} subject={{answer:line.content}}/>}
          {session.previewAt===i&&stops.length>0&&<DraftStrip disabled={busy} onView={openPlan} stops={stops}/>}
        </View>)}
        {stale&&<T raw>{copy('The trip has changed. Start a new chat to use it.','行程已更改，请开启新对话。')}</T>}
        {proposal&&row&&<View testID="helper-proposal" onLayout={e=>{
          const {y,height}=e.nativeEvent.layout;
          card.current={proposal,top:y,height};
          goBottom();
        }}>
          <ProposalCard proposal={proposal} answer={lines.filter(l=>l.role==='assistant').map(l=>l.content).join('\n')}
            row={row} disabled={busy} apply={apply} keep={()=>{setError('');update({...session,proposal:undefined})}}/>
        </View>}
        {session.applied&&!stale&&<Panel style={{gap:4}}>
          <View style={[common.row,{flexWrap:'wrap'}]} accessibilityLiveRegion="polite">
            <T raw style={{flexGrow:1}}>{copy('Trip updated','行程已更新')}</T>
            <Button mode="plain" icon="reset" disabled={busy} onPress={undoApplied}>{copy('Undo','撤销')}</Button>
          </View>
          {session.applied.review.map((title,i)=><T raw key={i} kind="small">{copy('Check this booking','请核对预订')+' · '+title}</T>)}
        </Panel>}
        {!!links.length && <View style={common.wrap}>{links.map(link=>link==='visa'?
          <Button key={link} mode="soft" icon="globe" onPress={()=>device.launch('visa')}>{copy('Check how you can enter','查询入境方式')}</Button>:isKnowId(link)?
          <Button key={link} mode="soft" icon="book" onPress={()=>onGuide(link)}>{knowIndex.find(row=>row[0]===link)![zh?4:3]}</Button>:
          <Button key={link} mode="soft" icon="map" onPress={()=>onCity(link)}>{t(cityIds.find(id=>id===link)?cities[link as keyof typeof cities].name:link)}</Button>)}</View>}
        {busy && <><View style={styles.user}><T raw style={{color:palette.onPhoto}}>{pendingText}</T></View>
          <View accessibilityLiveRegion="polite" style={[common.row,{paddingVertical:4}]}><View {...mark('typing')} style={[common.row,{gap:4}]}>{[0,1,2].map(n=><View key={n} style={[{width:8,height:8,borderRadius:999,backgroundColor:palette.accent},order(n)]}/>)}</View><T raw kind="small">{copy('Checking…','正在核对…')}</T></View></>}
        {!!error && <View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{error}</T>
          {!!hint&&!retrySignIn&&<T raw kind="small">{hint}</T>}
        </View>}
        {!!draft && !itinerary && <T raw>{copy('Dates or guide details changed. Review the draft.','日期或攻略有更新，请检查行程草稿。')}</T>}
        {lost&&<View accessibilityLiveRegion="polite">
          <T raw>{retrySignIn?signInRetry(zh):copy('No connection. Your trip and guides are available offline.','暂无网络，行程和攻略仍可使用。')}</T>
          {!!hint&&retrySignIn&&<T raw kind="small">{hint}</T>}
          <Button mode="plain" disabled={checking} onPress={()=>void refresh()}>{retrySignIn?copy('Try again','重试'):copy('Check connection','重新检查连接')}</Button>
        </View>}
        {flexible&&summary}
        {scrollNotes&&<>{allowance}{reminder}</>}
      </ScrollView>
      {!flexible&&summary}
      {!scrollNotes&&allowance}
      <View testID="helper-composer" style={styles.composer}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy('Travel tools','旅行工具')} disabled={busy} onPress={()=>showLocal({kind:'tools'})}
          style={({pressed})=>[styles.avatar,{backgroundColor:pressed?palette.line:palette.canvas,opacity:busy?.55:1}]}>
          <Icon name="plus" size={23} color={palette.accent}/>
        </Pressable>
        <TextInput ref={composer} editable={!busy} accessibilityLabel={copy('Your trip or question','行程或问题')} multiline scrollEnabled numberOfLines={Platform.OS==='web'?1:undefined} value={text} onChangeText={setText}
          onContentSizeChange={Platform.OS==='web'?undefined:e=>resizeInput(Math.ceil(e.nativeEvent.contentSize.height))}
          blurOnSubmit={Platform.OS==='web'} onSubmitEditing={()=>void send(text)}
          maxLength={1800} placeholderTextColor={palette.muted} placeholder={localOnly?copy('Find a station or check your trip','查车站或行程'):draft||regional?copy(narrow?'Edit or ask…':'Edit your trip or ask…','调整行程或提问…'):copy('Ask or plan a trip…','提问或规划行程…')}
          style={{flex:1,color:palette.ink,fontSize:16,lineHeight:22,minHeight:44,height:inputHeight,maxHeight:maxInputHeight,paddingHorizontal:8,paddingVertical:11}}/>
        <Pressable accessibilityRole="button" accessibilityLabel={busy?copy('Stop','停止'):copy('Send','发送')}
          disabled={!busy&&!canSubmit} onPress={busy?cancel:()=>void send(text)}
          style={({pressed})=>[styles.avatar,{opacity:pressed ? .8 : 1,backgroundColor:busy||canSubmit?palette.accentFill:palette.track}]}>
          <Icon name={busy?'close':'submit'} color={busy||canSubmit?palette.onPhoto:palette.muted} size={23}/>
        </Pressable>
      </View>
      {!scrollNotes&&reminder}
    </View>
    {!!quick&&<AssistantTools key={(device.row?.key??'')+'-'+quick.kind} request={quick} device={device} catalog={catalog}
      onClose={()=>request(undefined)} onPick={kind=>showLocal({kind})}/>}
    {sheet==='permission'&&<HelperConsent onClose={()=>setSheet(undefined)} onAgree={()=>{setSheet(undefined);void send(pendingText)}}/>}
    {sheet==='login'&&<Sheet title={copy('Sign in to ask','登录后提问')} onClose={()=>setSheet(undefined)}>
      <VerifiedMethods methods={methods} onDone={()=>{setSheet(undefined);setError('');void refresh()}}/>
      {!account&&<Button mode="plain" onPress={()=>{setSheet(undefined);onAccount()}}>{copy('I have a sign-in key','我有登录密钥')}</Button>}
    </Sheet>}
    {sheet==='membership'&&showPlans&&<Membership appStoreURL={status.appStoreURL} appleSubscription={status.appleSubscription} dailyQuestionLimit={status.dailyQuestionLimit} playPasses={status.playPasses} member={status.member} passes={status?.passes} tripStart={row?.start??draft?.start??regional?.start} onRefresh={refresh} onClose={()=>setSheet(undefined)}/>}
    {sheet==='reset' && <Sheet title={copy('Start a new chat?','开启新对话？')} onClose={()=>setSheet(undefined)}>
      <T raw>{copy('Clear these messages and the draft? Saved trips will remain.','清除对话和当前草稿？已保存的行程不受影响。')}</T>
      <Button onPress={()=>{update(emptyChat);setSheet(undefined);setLinks([]);setError('');setText('');setPendingText('');}}>{copy('New chat','新对话')}</Button>
      <Button mode="plain" onPress={()=>setSheet(undefined)}>Cancel</Button>
    </Sheet>}
    {sheet==='schedule'&&itinerary&&draft&&<DraftPreview trip={itinerary}
      {...{catalog,draft,initialDay,onCopy,openUrl}} saved={session.saved} onSave={save}
      onUndo={session.undo?undo:undefined} changeLabel={changes[0]}
      onChange={applyEdit} onClose={()=>setSheet(undefined)}
      onAsk={day=>{setText(zh?'第 '+day+' 天，':'Day '+day+': ');setSheet(undefined)}}/>}
  </KeyboardAvoidingView>;
}

const styles=StyleSheet.create({
  main:{flex:1,alignSelf:'center',width:'100%',maxWidth:800,paddingHorizontal:16,paddingBottom:12},
  avatar:{alignItems:'center',justifyContent:'center',width:44,height:44,borderRadius:22,backgroundColor:palette.accentFill},
  row:{flexDirection:'row',alignItems:'center',gap:12,paddingLeft:12,minHeight:64},
  user:{maxWidth:'87%',alignSelf:'flex-end',backgroundColor:palette.accentFill,padding:12,borderRadius:22,borderBottomRightRadius:10},
  answer:{alignSelf:'flex-start',paddingVertical:8,paddingHorizontal:4},
  composer:{...depth.card,flexDirection:'row',alignItems:'flex-end',gap:8,padding:8,borderWidth:1,borderRadius:22,borderColor:palette.line,backgroundColor:palette.paper},
  draft:{...depth.card,borderWidth:1,borderColor:palette.line,borderRadius:22,paddingHorizontal:12,paddingVertical:8,marginBottom:8,backgroundColor:palette.paper},
});
