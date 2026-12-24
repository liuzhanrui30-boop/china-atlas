import {mark,order} from './motion';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {DraftStrip} from './DraftStrip';
import {areaStops,cityStops,draftChanges} from './draftStops';
import {tripRange} from './dates';
import {changeSummary} from './regionChoices';
import {Report} from './Report';
import {regionalReply} from './regionAgent';
import {validRegionPreferences,regionalDays,regionalGuide,type RegionalPreferences} from './regionPlan';
import {AssistantAccess} from './AssistantAccess';
import {AtlasSky} from './AtlasSky';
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
import { emptyChat, makePlan, planSchema, tripSpec, type ChatLine, type ChatSession } from './agent';
import { localAgent, type AgentReply } from './localAgent';
import { hostedKnows } from './hosted';
import { citiesNamed } from './tripPrompt';
import type { GuideTopic } from './essentials';
import { isKnowId, knowIndex, type KnowId } from './knowHowIndex';
import { topicGuide } from './topicGuide';
import { Button, common, depth, Icon, palette, Panel, Sheet, T } from './ui';

import { planURL as endpoint } from './endpoints';
import {AssistantJourney} from './AssistantJourney';
import {AssistantTools,type OnDevice} from './AssistantTools';
import {quickRequest,type QuickRequest} from './quickRequest';
import {answerScroll} from './answerScroll';
import {looksPrivate} from './privacy';
import {limitResponse} from './planLimits';
const replySchema = z.strictObject({regional:z.custom<RegionalPreferences>(validRegionPreferences).optional(),content:z.string().trim().min(1).max(4800), draft:planSchema.optional(),
  topics:z.array(z.string().max(40)).max(24).optional()}).refine(r=>!r.draft||!r.regional);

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
    {collapse&&<Pressable accessibilityRole="button" accessibilityState={{expanded:full}}
      onPress={()=>show(!full)} style={[common.row,{gap:8,alignSelf:'flex-start',minHeight:44}]}>
      <T raw kind="label">{full?(zh?'收起':'Show less'):(zh?'展开完整建议':'Read all advice')}</T>
      <Icon name={full?'up':'down'} size={15}/>
    </Pressable>}
  </>;
}

export function AIPlanner({ device,onCopy,openUrl,savedRegion,onFind,initialText, consume, onAccount, catalog, onRegional, onSave, onRequest, onCity, trip, session, update, onGuide }: {
  device:OnDevice;onFind:()=>void;initialText?:string;consume?:()=>void;onAccount:()=>void; catalog: Place[]; onSave: (trip:Trip)=>void; onRequest?: (draft?:Trip)=>void;
  onRegional:(plan:RegionalPreferences,date?:string)=>void;
  openUrl:(url:string)=>void;onCopy:(value:string)=>void;
  savedRegion?:RegionalPreferences;trip?: Trip; session: ChatSession; update: (next:ChatSession)=>void;
  onCity:(name:string)=>void; onGuide:(key:KnowId)=>void;
}) {
  const {width,height,fontScale}=useWindowDimensions();
  const narrow=width<365||fontScale>1.19;
  const wide=width>=720;
  const language=useLanguage();
  const zh=language==='zh';
  const t=useTranslate();
  const copy=(en:string,cn:string)=>zh?cn:en;
  const [text,setText]=useState(initialText||'');
  useEffect(()=>{if(initialText)consume?.()},[]);
  const [ready,setReady]=useState(false);
  const [checking,setChecking]=useState(!!endpoint);
  const probe=useRef<AbortController|null>(null);
  const connecting=checking&&!ready&&session.online!==false;
  const [requiresLogin,requireLogin]=useState(false);
  const [busy,setBusy]=useState(false);
  const [initialDay,setInitialDay]=useState(0);
  const [sheet,setSheet]=useState<'permission'|'info'|'reset'|'schedule'>();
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
  const [links,setLinks]=useState<string[]>([]);
  const pending=useRef<AbortController|null>(null);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const {lines,draft,regional}=session;
  const region=regional?regionalGuide(regional.id).region:undefined;
  const regionDays=regional?regionalDays(regional):[];
  const changes=regional&&session.previousRegion?changeSummary(session.previousRegion,regional,zh):
    draft&&session.undo?draftChanges(session.undo,draft,language):[];
  const {snapshot:account}=useAccount();
  const active=ready && session.online!==false;
  const itinerary=useMemo(()=>{
    try { return draft ? makePlan(draft,catalog) : undefined; } catch { return undefined; }
  },[draft,catalog]);
  const journeyDays=itinerary?.days??regionDays;
  const party=regional?.people??draft?.people??1;
  const stops=useMemo(()=>itinerary?cityStops(itinerary,language):regional?areaStops(regional,language):[],[itinerary,regional,language]);
  const underway=device.row?.phase==='now';
  const saved=device.row&&device.row.phase!=='previous'&&device.bookings?.days.length?device.bookings:undefined;
  const samples=saved?(underway?[
    saved.items.some(item=>!item.done&&item.kind==='train')?
      [copy('When is my next train?','我的火车几点出发？'),'bookings','ticket'] as const:
      [copy('Which station do I need?','查找我的出发站'),'stations','train'] as const,
    [copy('Where is my hotel?','我的酒店在哪？'),'hotel','bed'],
    [copy('How much have I spent?','我花了多少钱？'),'spending','wallet']
  ] as const:[
    [copy('What’s on my first day?','第一天怎么安排？'),'now','calendar'],
    [copy('What’s the forecast?','查看行程天气'),'weather','weather'],
    saved.items.length?[copy('Where are my reservations?','我的预订在哪？'),'bookings','ticket'] as const:
      [copy('How can I pay in China?','在中国旅行怎么支付？'),'ask','wallet'] as const
  ] as const):undefined;
  const examples=[
    copy('6 days in Yunnan for two adults','两个人去云南玩六天'),
    copy('How can I pay in China?','在中国旅行怎么支付？'),
    copy('4 days in Chengdu for pandas and food','成都四天，想看熊猫和吃美食'),
  ];
  async function check() {
    if(!endpoint||probe.current)return;
    const controller=new AbortController();
    probe.current=controller;
    const timeout=setTimeout(()=>controller.abort(),7000);
    setChecking(true);
    try {
      const res=await fetch(endpoint+'/status',{cache:'no-store',signal:controller.signal});
      const info=res.ok?await res.json():{};
      if(probe.current!==controller)return;
      requireLogin(info.accountRequired===true);
      setReady(info.enabled===true);
    } catch {
      if(probe.current===controller)setReady(false);
    } finally {
      clearTimeout(timeout);
      if(probe.current===controller){probe.current=null;setChecking(false)}
    }
  }
  useEffect(()=>{void check();return ()=>{
    pending.current?.abort();pending.current=null;
    probe.current?.abort();probe.current=null;
  };},[]);
  const viewport=useRef(0),latest=useRef(0),contentHeight=useRef(0);
  const requestRow=useRef<{line:ChatLine;top:number}>(undefined);
  const goBottom=()=>requestAnimationFrame(()=>{
    const request=requestRow.current;
    const question=request&&request.line===lines.at(-2)?request.top:undefined;
    const top=answerScroll(viewport.current,contentHeight.current,latest.current,question,!!(busy||error));
    scroll.current?.scrollTo({y:top,animated:false});
  });
  useEffect(()=>{if(lines.length)goBottom();},[lines,busy,error]);
  function loadTrip() {
    if(savedRegion){
      setError('');
      update({lines:[],regional:savedRegion,online:session.online===false?false:undefined});
      return;
    }
    if(!trip) return;
    const imported=tripSpec(trip);
    try {
      makePlan(imported,catalog);
      update({...session,draft:imported,previewAt:0,lines:[{role:'assistant',content:copy('I copied the route and stops. Your original trip stays unchanged.','已复制路线和景点。原行程保持不变。')}]});
    } catch {setError(copy('This trip has past dates or conflicting stops. Start with new dates.','行程已过期或有景点冲突，请从新日期开始。'));}
  }
  function problem(e:unknown) {
    if(e instanceof Error && !(e instanceof z.ZodError)) {
      if(e.message.includes('does not fit'))return copy('That sight does not fit this day. Check the city, transfer time and opening days.','这个景点排不进当天，请核对城市、交通时间和开放日期。');
      if(e.message.startsWith('Could not fit:')) {
        const names=catalog.filter(place=>e.message.includes(place.id)).map(place=>t(place.name)).join(', ');
        return copy('This change would remove a must-see stop. Try another day. ','这次调整会移除必去景点，请选择另一天。')+names;
      }
      return t(e.message);
    }
    return copy('Check your dates, times and trip length (1–30 days).','请检查日期、时间和行程天数（1 至 30 天）。');
  }
  async function send(raw:string, mode?:boolean) {
    const q=raw.trim();
    if(!q || busy || pending.current) return;
    const local=quickRequest(q,!!draft||!!regional);
    if(local){
      setSheet(undefined);setError('');setText('');setPendingText('');showLocal(local);
      return;
    }
    if(mode===undefined && (connecting || (ready && (session.online===undefined || (active&&requiresLogin&&!plannerAccess(endpoint)))))) {
      setPendingText(q);setSheet('permission');return;
    }
    const live=mode??active;
    if(live && requiresLogin && !plannerAccess(endpoint)){
      setSheet(undefined); setText(q);
      setError(copy('Open Account to sign in, or continue with offline guides.','请打开账号页登录，或继续使用离线攻略。'));
      return;
    }
    if(live && (looksPrivate(q)||lines.slice(-10).some(line=>line.role==='user'&&looksPrivate(line.content)))){
      setSheet(undefined);setText(q);
      setError(copy('A message may contain a private code, payment or passport number. Remove it or start a new chat before using DeepSeek.','消息可能含密钥、账号或证件号，请删除或开启新对话后再使用 DeepSeek。'));
      return;
    }
    const user:ChatLine={role:'user',content:q};
    const controller=new AbortController();
    pending.current=controller;setBusy(true);setError('');setText('');setPendingText(q);setSheet(undefined);
    const timeout=setTimeout(()=>controller.abort(),60000);
    try {
      let answer:AgentReply;
      // Newer cities are planned here until the hosted service has them.
      if(live && endpoint && hostedKnows([...draft?.cities??[],...citiesNamed(q)])) {
        const messages=[...lines.slice(-10).map(({role,content})=>({role,content})),user];
        while(messages.reduce((n,m)=>n+m.content.length,0)>18000)messages.splice(0,2);
        if(regional&&!validRegionPreferences(regional))throw Error('Invalid regional trip');
        const route=draft&&planSchema.parse(draft);
        if(route)route.details=route.details.map(({day,stops,startTime})=>({day,stops,startTime}));
        const response=await fetch(endpoint,{method:'POST',signal:controller.signal,credentials:'omit',redirect:'error',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({language,messages,draft:route,regionalSupport:true,regional,...(requiresLogin?{token:plannerAccess(endpoint)}:{})})});
        if(response.status===401){await forgetSync();throw Error('login')}
        if(response.status===429||response.status===403){
          const reason=await response.json().catch(()=>null);
          if(response.status===403&&reason?.code!=='sign_in_required')throw Error('network');
          if(pending.current===controller){setText(q);setError(limitResponse(reason?.code,language).error)}
          return;
        }
        if(!response.ok)throw Error('network');
        answer=replySchema.parse(await response.json());
      } else answer=regional?regionalReply(q,regional,language):localAgent(q,draft,catalog,language);
      if((answer.draft&&regional)||(answer.regional&&(draft||regional&&answer.regional.id!==regional.id)))throw Error('Unexpected route type');
      if(controller.signal.aborted) return;
      if(answer.draft) makePlan(answer.draft,catalog);
      setLinks([...new Set([...(answer.topics??[]),...(answer.guide?[answer.guide]:[])].map(id=>Object.hasOwn(topicGuide,id)?topicGuide[id as GuideTopic]:id))].slice(0,3));
      const prior=lines.slice(-38);
      const previewAt=answer.regional||answer.draft?prior.length+1:
        session.previewAt===undefined?undefined:session.previewAt-(lines.length-prior.length);
      update({...session,online:mode??session.online,previewAt,
        lines:[...prior,user,{role:'assistant',content:answer.content}],
        ...(answer.regional?{regional:answer.regional,previousRegion:regional,saved:false}:{}),
        ...(answer.draft?{draft:answer.draft,undo:draft,saved:false}:{})});
    } catch(e) {
      if(pending.current!==controller) return;
      setText(q);
      setError(!live?problem(e):e instanceof Error&&e.message==='login'?
        copy('Sign in to China Atlas again or try offline.','请重新登录 China Atlas 或改用离线模式。'):
        copy('No verified reply. Your draft is unchanged. Retry or use offline mode.','未取得可验证的回复，草案未变。可重试或改用离线模式。'));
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
  const status=connecting?copy('Connecting…','正在连接…'):active?(requiresLogin&&!plannerAccess(endpoint)?(narrow?copy('Sign in','登录'):copy('China Atlas · Sign in','登录 China Atlas')):narrow?'DeepSeek':session.online?copy('DeepSeek · Online','DeepSeek · 在线'):copy('DeepSeek · Ready','DeepSeek · 可用')):narrow?copy('Offline','离线'):copy('Offline guides','离线向导');
  const access=<AssistantAccess cloud={requiresLogin||!ready}/>;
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
      previewAt:trimmed.length,lines:[...trimmed,{role:'assistant',content:copy('Restored your previous draft.','已恢复上一版行程。')}]});
    setLinks([]);setError('');
  };
  // Let long text and the keyboard share the scrollable area. Only the composer
  // stays pinned when the available Android window becomes short.
  const [short,setShort]=useState(false);
  const flexible=Platform.OS==='android'&&(short||fontScale>1.3);
  const header=<View style={[common.row,{paddingTop:lines.length?8:wide?24:12,paddingBottom:lines.length?8:0,flexWrap:'wrap',gap:8},
          !!lines.length&&{borderBottomWidth:1,borderColor:palette.line}]}>
        {lines.length>0&&!flexible&&<ToolGlyph icon="spark" size={36}/>}
        <View style={flexible?{width:'100%'}:lines.length?{flex:1}:{flexGrow:1}}>
          <T kind={lines.length?'card':'title'} style={!lines.length&&{fontSize:wide?34:narrow?22:28,lineHeight:wide?41:35,letterSpacing:-.7}}>Trip assistant</T>
          {lines.length>0&&<Pressable accessibilityRole="button" hitSlop={6} onPress={()=>{void check();setSheet('info');}} style={[common.row,{gap:4},Platform.OS==='android'&&{minHeight:44}]}>
            <T raw kind="small">{status}</T><Icon name="chevron" size={12}/>
          </Pressable>}
        </View>
        {lines.length ? <Button disabled={busy} mode="plain" icon="plus" onPress={()=>setSheet('reset')}>{copy('New chat','新对话')}</Button>:
          <Pressable accessibilityRole="button" hitSlop={4} onPress={()=>{
              if(active&&requiresLogin&&!plannerAccess(endpoint))onAccount();
              else{void check();setSheet('info');}
            }}
            style={({pressed})=>[common.row,{minHeight:44,gap:4,paddingHorizontal:12,borderRadius:22,backgroundColor:pressed?palette.tint:palette.paper},depth.card]}>
            <View style={{width:7,height:7,borderRadius:999,backgroundColor:active&&(!requiresLogin||account)?palette.successFill:palette.muted}}/>
            <T raw kind="small" style={{fontWeight:'500',color:palette.soft}}>{status}</T>
            <Icon name="chevron" size={13} color={palette.muted}/>
          </Pressable>}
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
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={styles.main} onLayout={Platform.OS==='android'?e=>setShort(e.nativeEvent.layout.height<460):undefined}>
      {!flexible&&header}
      <ScrollView ref={scroll} onLayout={e=>{viewport.current=e.nativeEvent.layout.height}}
        onContentSizeChange={(_,h)=>{contentHeight.current=h;if(lines.length)goBottom()}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        style={{flex:1,marginHorizontal:-12}} contentContainerStyle={{gap:12,paddingHorizontal:12,paddingVertical:16}}>
        {flexible&&header}
        {regional&&region&&!lines.length&&!busy&&<Panel style={{gap:12}}>
          <T kind="card">Ask about this trip</T>
          <T raw kind="small">{copy('Review or edit the message before sending. Changes stay in a draft until you open and save it. Hotel addresses and checklist progress stay private.',
            '发送前可编辑问题。行程修改仅供预览，打开后需另行保存。酒店地址和勾选进度不会发送。')}</T>
          <View style={common.wrap}>
            {[copy('Where should we stay?','住哪里？'),copy('How much will it cost?','预算多少？'),copy('Add a free day','加一天自由活动')].map(s=>
              <Button key={s} mode="soft" onPress={()=>setText(s)}>{s}</Button>)}
          </View>
          {session.online!==false&&(active||connecting)&&<Button mode="plain" onPress={()=>update({...session,online:false})}>{copy('Use offline guides','使用离线向导')}</Button>}
        </Panel>}
        {!regional&&!lines.length && !busy && <View style={{gap:wide?20:12}}>
          {saved?<AssistantJourney bookings={saved} active={underway} onFind={onFind}
            onNext={()=>showLocal({kind:underway?'now':'prepare'})}
            onEdit={underway?()=>device.launch('now'):loadTrip}/>:<Pressable
            accessibilityRole="button" accessibilityLabel={copy('Help me choose a route','帮我选路线')} onPress={onFind}
            style={({pressed})=>[depth.card,{minHeight:wide?282:height<740?198:236,alignItems:'center',paddingHorizontal:16,paddingTop:wide?32:height<740?16:24,
              paddingBottom:wide?145:height<740?100:118,borderRadius:22,overflow:'hidden',gap:8},pressed&&{opacity:.92}]}>
            <AtlasSky/>
            <T raw kind="heading" style={{fontSize:wide?34:narrow?28:34,lineHeight:wide?46:narrow?35:39,letterSpacing:-1,color:palette.onPhoto,textAlign:'center'}}>
              {copy('Where to next?','下一站去哪？')}
            </T>
            <View style={[common.row,{gap:8,borderColor:palette.photoLine,borderWidth:1,paddingVertical:8,paddingHorizontal:12,
              backgroundColor:palette.photoGlass,borderRadius:22}]}>
              <T raw kind="label" style={{fontSize:wide?16:15,lineHeight:wide?21:19,color:palette.onPhoto,flexShrink:1,textAlign:'center'}}>
                {copy('Help me choose a route','帮我选路线')}
              </T>
              <Icon name="right" color={palette.onPhoto} size={15}/>
            </View>
          </Pressable>}
          <View style={[common.row,{justifyContent:'space-between',marginBottom:-7,marginTop:-5,flexWrap:'wrap',gap:0}]}>
            <T raw kind="card" style={{fontSize:20}}>{copy('Try asking','可以这样问')}</T>
            {session.online!==false&&(active||connecting)?
              <Pressable accessibilityRole="button" onPress={()=>update({...session,online:false})}
                style={({pressed})=>[common.row,{gap:4,minHeight:44},pressed&&{opacity:.6}]}>
                <Icon name="disconnected" size={15}/><T raw kind="label">{copy('Use offline guides','使用离线向导')}</T>
              </Pressable>:null}
          </View>
          <Panel style={{gap:0,padding:0,overflow:'hidden'}}>
            {samples?samples.map(([item,kind,icon],i)=>
              <Pressable accessibilityRole="button" accessibilityLabel={item} key={kind} onPress={()=>kind==='ask'?void send(item):showLocal(quickRequest(item)??{kind})}
                style={({pressed})=>[styles.row,pressed&&{backgroundColor:palette.pale}]}>
                <ToolGlyph icon={icon} size={38}/>
                <View style={[common.row,{flex:1,paddingRight:16,minHeight:wide?73:65,paddingVertical:8},i>0&&{borderTopWidth:1,borderColor:palette.separator}]}>
                  <T raw style={{flex:1,color:palette.ink,lineHeight:21,fontSize:wide?17:16}}>{item}</T>
                  <Icon name="chevron" size={16} color={palette.muted}/>
                </View>
              </Pressable>):examples.map((item,i)=><Pressable accessibilityRole="button" accessibilityLabel={item} key={item} onPress={()=>void send(item)}
              style={({pressed})=>[styles.row,pressed&&{backgroundColor:palette.pale}]}>
              {i===1?<View style={{width:46,alignItems:'center'}}><ToolGlyph icon="wallet" size={44}/></View>:
               <Image source={i===0?images.yn0!.source:require('../assets/sights/panda-base.jpg')} style={{width:46,height:46,borderRadius:16}}/>}
              <View style={[common.row,{flex:1,paddingRight:16,minHeight:wide?80:69,paddingVertical:12},i>0&&{borderTopWidth:1,borderColor:palette.separator}]}>
                <T raw style={{flex:1,color:palette.ink,lineHeight:22,fontSize:wide?17:16}}>{item}</T>
                <Icon name="external" size={17} color={palette.accent}/>
              </View>
            </Pressable>)}
          </Panel>

        </View>}
        {lines.map((line,i)=><View key={i} {...mark(i>=lines.length-2&&'rise')} style={{gap:12}}
          onLayout={i===lines.length-1?e=>{latest.current=e.nativeEvent.layout.y;goBottom()}:
            i===lines.length-2&&line.role==='user'?e=>{requestRow.current={line,top:e.nativeEvent.layout.y};goBottom()}:undefined}>
          <View style={line.role==='user'?styles.user:styles.answer}>
            {line.role==='user'?<T raw selectable style={{color:palette.onPhoto,fontSize:16,lineHeight:24}}>{line.content}</T>:
              <DraftMessage value={line.content} active={session.previewAt===i&&stops.length>0}/>}
          </View>
          {line.role==='assistant'&&<Report key={line.content} subject={{answer:line.content}}/>}
          {session.previewAt===i&&stops.length>0&&<DraftStrip disabled={busy} onView={openPlan} stops={stops}/>}
        </View>)}
        {!!links.length && <View style={common.wrap}>{links.map(link=>link==='visa'?
          <Button key={link} mode="soft" icon="globe" onPress={()=>device.launch('visa')}>{copy('Check how you can enter','查询入境方式')}</Button>:isKnowId(link)?
          <Button key={link} mode="soft" icon="book" onPress={()=>onGuide(link)}>{knowIndex.find(row=>row[0]===link)![zh?4:3]}</Button>:
          <Button key={link} mode="soft" icon="map" onPress={()=>onCity(link)}>{t(cityIds.find(id=>id===link)?cities[link as keyof typeof cities].name:link)}</Button>)}</View>}
        {busy && <><View style={styles.user}><T raw style={{color:palette.onPhoto}}>{pendingText}</T></View>
          <View accessibilityLiveRegion="polite" style={[common.row,{paddingVertical:4}]}><View {...mark('typing')} style={[common.row,{gap:4}]}>{[0,1,2].map(n=><View key={n} style={[{width:8,height:8,borderRadius:999,backgroundColor:palette.accent},order(n)]}/>)}</View><T raw kind="small">{copy('Checking your request…','正在核对需求…')}</T></View></>}
        {!!error && <View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{error}</T>
          {active && <Button mode="plain" onPress={()=>void send(text,false)}>{copy('Try offline','使用离线模式')}</Button>}</View>}
        {!!draft && !itinerary && <T raw>{copy('Guide or date changes affected this plan. Please revise it.','日期或攻略已变化，请调整草案。')}</T>}
        {flexible&&summary}
      </ScrollView>
      {!flexible&&summary}
      <View style={styles.composer}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy('Travel tools','旅行工具')} disabled={busy} onPress={()=>showLocal({kind:'tools'})}
          style={({pressed})=>[styles.avatar,{backgroundColor:pressed?palette.line:palette.canvas,opacity:busy?.55:1}]}>
          <Icon name="plus" size={23} color={palette.accent}/>
        </Pressable>
        <TextInput editable={!busy} accessibilityLabel={copy('Your trip preferences','你的旅行需求')} multiline numberOfLines={1} value={text} onChangeText={setText}
          blurOnSubmit={Platform.OS==='web'} onSubmitEditing={()=>void send(text)}
          maxLength={1800} placeholderTextColor={palette.muted} placeholder={draft||regional?copy(narrow?'Edit or ask…':'Edit your trip or ask…','调整行程或提问…'):copy('Ask or plan a trip…','提问或规划行程…')}
          style={{flex:1,color:palette.ink,fontSize:16,minHeight:44,maxHeight:104,paddingHorizontal:8,paddingVertical:12}}/>
        <Pressable accessibilityRole="button" accessibilityLabel={busy?copy('Stop','停止'):copy('Send','发送')}
          disabled={!busy&&!text.trim()} onPress={busy?cancel:()=>void send(text)}
          style={({pressed})=>[styles.avatar,{opacity:pressed ? .8 : 1,backgroundColor:busy||text.trim()?palette.accentFill:palette.track}]}>
          <Icon name={busy?'close':'submit'} color={busy||text.trim()?palette.onPhoto:palette.muted} size={23}/>
        </Pressable>
      </View>
    </View>
    {!!quick&&<AssistantTools key={(device.row?.key??'')+'-'+quick.kind} request={quick} device={device} catalog={catalog}
      onClose={()=>request(undefined)} onPick={kind=>showLocal({kind})}/>}
    {sheet==='permission' && <Sheet title={copy('Use DeepSeek for this chat?','此对话使用 DeepSeek？')} onClose={()=>setSheet(undefined)}>
      {access}
      <T raw>{copy('The operator and DeepSeek receive your question, up to 10 recent messages and the draft itinerary. Hotel addresses, booking numbers and notes stay on your device. Leave out passport numbers and private information.','运营方及 DeepSeek 会收到本次提问、最近最多 10 条消息与当前行程草案。酒店地址、预订编号及备注留在本机。请勿输入证件号码和隐私信息。')}</T>
      <T raw selectable>{pendingText}</T>
      {checking&&!ready?<T raw kind="small">{copy('Checking the connection. You can use saved guides now.','正在检查网络。你可以立即使用离线攻略。')}</T>:
       !ready?<Button mode="soft" onPress={()=>void check()}>{copy('Check connection','重新检查连接')}</Button>:
       requiresLogin&&!plannerAccess(endpoint)?<>
        <T raw kind="small">{copy('Sign in, then return and send your question. Nothing is sent to DeepSeek until you agree.','登录后请返回重发，确认前不会向 DeepSeek 发送内容。')}</T>
        <Button onPress={()=>{setText(pendingText);setSheet(undefined);onAccount()}}>{copy('Create account or sign in','创建账号或登录')}</Button>
      </>:<Button onPress={()=>void send(pendingText,true)}>{copy('Allow for this chat','允许本次对话')}</Button>}
      <Button mode="outline" onPress={()=>void send(pendingText,false)}>{copy('Stay offline','仅使用离线模式')}</Button>
    </Sheet>}
    {sheet==='info' && <Sheet title={status} onClose={()=>setSheet(undefined)}>
      {access}
      <T raw>{connecting?copy('Checking DeepSeek. Saved guides are available now.','正在连接 DeepSeek。离线攻略可立即使用。'):ready?copy('DeepSeek can use local guides and the schedule planner. It cannot check live availability or make bookings. Start a new chat to clear this conversation.','DeepSeek 可查本地攻略并排程，不能查询实时库存或代下单。新建对话可清空本次聊天。'):
        copy('Online answers are unavailable. The offline assistant supports common questions and basic trip changes.','在线服务暂不可用。离线助手支持常见问答和基础行程修改。')}</T>
      {ready && <Button disabled={busy} onPress={()=>{update({...session,online:active?false:undefined});setSheet(undefined);}}>{active?copy('Use offline guides','使用离线向导'):copy('Enable DeepSeek','启用 DeepSeek')}</Button>}
      {requiresLogin&&ready&&!plannerAccess(endpoint)&&<Button onPress={()=>{setSheet(undefined);onAccount()}}>{copy('Create account or sign in','创建账号或登录')}</Button>}
      {connecting&&<Button mode="soft" onPress={()=>{update({...session,online:false});setSheet(undefined);}}>{copy('Use offline guides','使用离线向导')}</Button>}
      {!!endpoint&&!ready&&!checking&&<Button mode="outline" onPress={()=>void check()}>{copy('Check connection','重新检查连接')}</Button>}
      {onRequest && <Button mode="outline" onPress={()=>{setSheet(undefined);onRequest(itinerary);}}>Request human travel specialist</Button>}
    </Sheet>}
    {sheet==='reset' && <Sheet title={copy('Start a new chat?','开启新对话？')} onClose={()=>setSheet(undefined)}>
      <T raw>{copy('Clear these messages and the draft? Saved trips will remain.','清除对话和当前草案？已保存的行程会保留。')}</T>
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
