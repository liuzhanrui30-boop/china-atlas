import {timelineVisits} from './notices';
import {VisitNotices} from './VisitNotices';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Keyboard,PanResponder,Platform,Pressable,TextInput,useWindowDimensions,View,type GestureResponderEvent} from 'react-native';
import {BookingWallet,ReservationLink} from './BookingWallet';
import type {BookingContext} from './bookings';
import {clock,min,minute,type Info} from './dayDetails';
import {proposeEdit,repairDay,type DayEdit,type Proposal} from './dayEdits';
import {dismissLayer,horizontalDrag,swipeDay} from './dayInteraction';
import {cityForDay,type DaySource} from './dayModel';
import {printableTimeline,publicDay,totals} from './dayPrint';
import {dayTimeline,type Timeline,type TimelineItem} from './dayTimeline';
import {useLanguage} from './language';
import {Navigate} from './Navigate';
import {addCustomItemToDay,formatDayTitle,removeCustomItemFromDay} from './planner';
import {RegionalOutlook} from './RegionalOutlook';
import {StopArt} from './StopArt';
import {changeFreeDay,regionalDays,type RegionalPreferences} from './regionPlan';
import {sendFile} from './sendFile';
import {loadSightGuides,type Guides} from './sightGuides';
import {gateKey} from './wayfinding';
import {Button,common,Icon,IconButton,palette,radius,Sheet,size,T,type IconName} from './ui';

const symbols:Record<TimelineItem['kind'],IconName>={
  free:'time',breakfast:'food',lunch:'food',dinner:'food',leave:'bed',move:'navigate',return:'bed',rest:'time',visit:'pin',
  evening:'walk',pack:'trip',station:'ticket',journey:'train',arrival:'plane',luggage:'trip',checkin:'bed',
};
type Props={
  onAsk?:(text:string)=>void;
  source:DaySource;index:number;onSelect:(i:number)=>void;onClose:()=>void;onChange:(s:DaySource)=>boolean;
  reservations?:BookingContext;openUrl:(s:string)=>void;done?:string[];
  onMap?:(i:number)=>void;onApply?:(p:RegionalPreferences)=>void;
};
type Overlay={kind:'edit';row:TimelineItem}|{kind:'choose';replace?:string}|{kind:'card';value:string;waiter?:boolean}|
  {kind:'nav';pin:string;from?:string;personal?:boolean}|{kind:'issue';proposal:Proposal}|
  {kind:'notes'|'print'|'wallet'}|{kind:'note'};

function Lines({lines}:{lines:Info[]}){
  return <>{lines.map(({label,value},i)=><View key={i} style={{gap:3}}>
    <T raw kind="label" style={{color:palette.soft}}>{label}</T><T raw selectable>{value}</T>
  </View>)}</>;
}
function EditItem({view,row,close,change,replace,children}:{view:Timeline;row:TimelineItem;close:()=>void;children?:ReactNode;
  change:(edit:DayEdit)=>void;replace:(id:string)=>void}){
  const z=useLanguage()==='zh',stop=row.stop;
  const [at,setTime]=useState(clock(row.start).slice(0,5));
  const [length,setLength]=useState(String(row.visitMinutes??row.end-row.start));
  const time=z?'开始时间':'Start time',duration=z?'时长（分钟）':'Length in minutes';
  const valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(at)&&/^\d{1,3}$/.test(length)&&Number(length)>=5&&Number(length)<=720;
  const pos=view.day.stops.findIndex(s=>s.id===stop?.id);
  const prior=view.day.timing[row.id];
  return <Sheet form title={z?'编辑安排':'Edit item'} detail={row.title} onClose={close}>
    <View style={common.row}>
      <View style={{flex:1,gap:6}}>
        <T raw kind="label" style={{color:palette.soft}}>{time}</T>
        <TextInput value={at} accessibilityLabel={time} onChangeText={setTime} maxLength={5} style={[common.input,{minHeight:48}]}/>
      </View>
      <View style={{flex:1,gap:6}}>
        <T raw kind="label" style={{color:palette.soft}}>{duration}</T>
        <TextInput value={length} accessibilityLabel={duration} keyboardType="number-pad" onChangeText={setLength} maxLength={3} style={[common.input,{minHeight:48}]}/>
      </View>
    </View>
    {!valid&&<T raw kind="small">{z?'时间格式为 09:30，时长为 5 分钟至 12 小时。':'Use 09:30 and a length of 5 min to 12 hr.'}</T>}
    <Button disabled={!valid} onPress={()=>change({kind:'time',id:row.id,
      at:minute(at)===row.start?prior?.at:minute(at),
      minutes:Number(length)===(row.visitMinutes??row.end-row.start)?prior?.minutes:Number(length)})}>{z?'保存时间':'Save time'}</Button>
    {!!prior&&<Button mode="plain" onPress={()=>change({kind:'time',id:row.id})}>{z?'恢复建议时间':'Reset timing'}</Button>}
    {stop&&<>
      <View style={common.wrap}>
        {pos>0&&<Button mode="soft" icon="up" onPress={()=>change({kind:'order',id:stop.id,offset:-1})}>{z?'往前移':'Move earlier'}</Button>}
        {pos>=0&&pos<view.day.stops.length-1&&<Button mode="soft" icon="down" onPress={()=>change({kind:'order',id:stop.id,offset:1})}>{z?'往后移':'Move later'}</Button>}
      </View>
      {!!view.day.options.length&&<Button mode="outline" icon="switch" onPress={()=>replace(stop.id)}>{z?'替换景点':'Replace visit'}</Button>}
      <Button mode="plain" icon="minus" onPress={()=>change({kind:'remove',id:stop.id})}>{z?'移除景点':'Remove visit'}</Button>
    </>}
    {children}
  </Sheet>;
}

function Note({save,close}:{save:(title:string,note:string)=>void;close:()=>void}){
  const z=useLanguage()==='zh';
  const [title,name]=useState(''),[text,note]=useState('');
  return <Sheet form title="Add note" onClose={close}>
    <T kind="label" style={{color:palette.soft}}>Title</T><TextInput accessibilityLabel={z?'标题':'Title'} style={common.input} maxLength={100} value={title} onChangeText={name}/>
    <T kind="label" style={{color:palette.soft}}>Note (optional)</T><TextInput accessibilityLabel={z?'备注':'Note'} multiline style={[common.input,{minHeight:88}]} maxLength={500} value={text} onChangeText={note}/>
    <Button disabled={!title.trim()} onPress={()=>save(title,text)}>Save note</Button>
  </Sheet>;
}

export function DayPage(props:Props){
  const {source,index,onClose}=props;
  const lang=useLanguage(),z=lang==='zh';
  const city=cityForDay(source,index);
  const [data,setData]=useState<{city:typeof city;guides:Guides;failed?:boolean}>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let alive=true;
    void loadSightGuides(city).then(guides=>{if(alive)setData({city,guides})},
      ()=>{if(alive)setData({city,guides:{},failed:true})});
    return ()=>{alive=false};
  },[city,attempt]);
  if(!data||data.city!==city)return <Sheet fullScreen title={z?'正在加载当天行程…':'Loading day…'} onClose={onClose}><View accessibilityRole="progressbar" accessibilityLabel={z?'正在加载当天行程…':'Loading day…'}/></Sheet>;
  return <TimelinePage key={index} {...props} guides={data.guides} retry={data.failed?()=>retry(v=>v+1):undefined}/>;
}

function TimelinePage({onAsk,source,index,guides,retry,onClose,onSelect,onChange,openUrl,reservations,onApply,onMap,done}:Props&{guides:Guides;retry?:()=>void}){
  const lang=useLanguage(),z=lang==='zh';
  const {width,fontScale}=useWindowDimensions();
  const stackTime=Platform.OS!=='web'&&width/fontScale<290;
  const [expanded,expand]=useState<string>();
  const [layers,setLayers]=useState<Overlay[]>([]);
  const overlay=layers.at(-1);
  function show(layer:Overlay){
    if(overlay?.kind==='edit')Keyboard.dismiss();
    setLayers(previous=>previous.at(-1)===overlay?[...previous,layer]:previous);
  }
  const [history,remember]=useState<DaySource[]>([]);
  const [error,fail]=useState('');
  const [busy,working]=useState(false);
  const touch=useRef<{x:number;y:number}|undefined>(undefined);
  const view=useMemo(()=>dayTimeline(source,index,lang,guides),[source,index,lang,guides]),{day,items}=view;
  const notices=<VisitNotices visits={timelineVisits(view)} openUrl={openUrl}/>;
  const regional='plan' in source?regionalDays(source.plan)[index]:undefined;
  const cityDay='trip' in source?source.trip.days[index]:undefined;
  const adjust=regional&&'plan' in source?changeFreeDay(source.plan,index,regional.kind==='free'?-1:1):undefined;
  const title=formatDayTitle(index,day.date,lang);
  const prev=index>0,next=index+1<day.count;
  function step(direction:number){
    if((direction>0?next:prev)&&!overlay)onSelect(index+direction);
  }
  useEffect(()=>{
    if(Platform.OS!=='web'||overlay)return;
    function arrow(e:KeyboardEvent){
      if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.repeat||e.defaultPrevented)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
    }
    window.addEventListener('keydown',arrow);
    return ()=>window.removeEventListener('keydown',arrow);
  },[index,day.count,overlay,onSelect]);
  function touchStart(e:GestureResponderEvent){
    const {touches}=e.nativeEvent;
    const start=touches[0];
    touch.current=touches.length===1&&start?{x:start.pageX,y:start.pageY}:undefined;
  }
  function touchEnd(e:GestureResponderEvent){
    const start=touch.current;touch.current=undefined;
    if(!start)return;
    const end=e.nativeEvent.changedTouches[0]??e.nativeEvent;
    const dx=end.pageX-start.x,dy=end.pageY-start.y;
    const direction=swipeDay(dx,dy);
    if(direction)step(direction);
  }
  // PanResponder resets dx/dy when it takes over from a row press. Keep the
  // original touch so even a short, fast swipe includes the first movement.
  const nativePan=useMemo(()=>Platform.OS==='web'?undefined:PanResponder.create({
    onStartShouldSetPanResponderCapture:e=>{touchStart(e);return false},
    onMoveShouldSetPanResponderCapture:(_,g)=>!overlay&&!!touch.current&&g.numberActiveTouches===1&&horizontalDrag(g.dx,g.dy),
    onPanResponderStart:(_,g)=>{if(g.numberActiveTouches>1)touch.current=undefined},
    onPanResponderTerminate:()=>{touch.current=undefined},
    onPanResponderRelease:touchEnd,
  }),[index,day.count,overlay,onSelect]);
  function clear(){setLayers([]);fail('')}
  function commit(value:DaySource,undo=false){
    if(!onChange(value)){setLayers([]);fail(z?'未能保存，请重试。':'Couldn’t save this change. Try again.');return}
    remember(list=>undo?list.slice(0,-1):[...list.slice(-19),source]);
    clear();expand(undefined);
  }
  function change(edit:DayEdit){
    const proposal=proposeEdit(source,view,edit,lang,guides);
    if(!proposal){show({kind:'issue',proposal:{candidate:source,message:z?'地区路线至少要保留一个景点。':'Keep at least one stop on this regional route.',fix:source,label:z?'保留景点':'Keep visit'}});return}
    if(proposal.message)show({kind:'issue',proposal});else commit(proposal.candidate);
  }
  function replace(id:string){show({kind:'choose',replace:id})}
  function navigate(pin:string,from?:string,personal?:boolean){show({kind:'nav',pin,from,personal})}
  function driver(pin:string){show({kind:'card',value:'麻烦送我到\n'+pin})}
  async function savePrint(){
    working(true);fail('');
    try{await sendFile('China-Atlas-'+day.date,await printableTimeline(source,lang,index),false)}
    catch{fail(z?'导出失败，请重试。':'Export failed. Try again.')}finally{working(false)}
  }
  const undo=history.at(-1);
  const style={width:'100%' as const,maxWidth:700,alignSelf:'center' as const,gap:8};
  // Keep each presenting sheet mounted. Closing a child restores the same
  // scroll position, open item and unfinished form on both native and web.
  function layerAt(depth:number):ReactNode{
    const layer=layers[depth];
    if(!layer)return null;
    const close=()=>{
      setLayers(previous=>dismissLayer(previous,layer));
      fail('');
    };
    switch(layer.kind){
      case 'notes':return <Sheet title={z?'出门前':'Before you go'} onClose={close}>
        <T raw kind="card">{view.summary}</T>
        {notices}
        <T raw kind="small">{totals(view,lang)}</T><Lines lines={view.notes}/>
        {day.hotel&&<>
          <T raw selectable>{day.hotel}</T>
          <Button mode="soft" icon="translate" onPress={()=>driver(day.hotel!)}>Show to driver</Button>
        </>}
        {layerAt(depth+1)}
      </Sheet>;
      case 'card':return <Sheet title={layer.waiter?(z?'出示给服务员':'Show to waiter'):'Show to driver'} onClose={close}>
        <View testID="day-card"><T raw selectable kind="card" style={{fontSize:size.large,lineHeight:40}}>{layer.value}</T></View>
      </Sheet>;
      case 'nav':return <Navigate address={layer.pin} privateAddress={layer.personal} from={layer.from} openUrl={openUrl} onClose={close}/>;
      case 'wallet':return reservations&&<BookingWallet context={reservations} date={day.date} onClose={close}/>;
      case 'edit':return <EditItem row={layer.row} {...{view,change,replace,close}}>{layerAt(depth+1)}</EditItem>;
      case 'note':return 'trip' in source&&<Note close={close}
        save={(label,text)=>commit({...source,trip:addCustomItemToDay(source.trip,index,label,text)})}/>;
      case 'choose':return <Sheet title={layer.replace?(z?'替换景点':'Replace visit'):(z?'添加景点':'Add visit')} onClose={close}>
        {day.options.map(s=><Pressable key={s.id} testID={'day-choice-'+s.id} accessibilityRole="button" accessibilityLabel={s.name}
          onPress={()=>change(layer.replace?{kind:'replace',id:layer.replace,with:s.id}:{kind:'add',id:s.id})}
          style={({pressed})=>[common.row,{minHeight:56},pressed&&{backgroundColor:palette.tint}]}>
          <View style={{flex:1}}><T raw kind="card">{s.name}</T>
            <T raw kind="small">{s.closed?(z?'通常不开放':'Usually closed'):s.area+' · '+min(s.minutes,z)}</T>
          </View><Icon name="plus"/>
        </Pressable>)}
        {layerAt(depth+1)}
      </Sheet>;
      case 'issue':{
        const issue=layer.proposal;
        return <Sheet title={z?'调整行程':'Adjust the day'} onClose={close}>
          <View testID="day-conflict"><T raw style={{color:palette.warning}}>{issue.message}</T></View>
          {issue.fix&&<Button onPress={()=>issue.fix===source?clear():commit(issue.fix!)}>{issue.label!}</Button>}
        </Sheet>;
      }
      case 'print':{
        const print=publicDay(source,index,lang,guides);
        return <Sheet fullScreen title={z?'打印预览':'Print view'} onClose={close}>
          <View testID="day-print" style={style}>
            <Button icon="download" onPress={savePrint} disabled={busy}>
              {Platform.OS==='web'?(z?'下载打印版':'Download printable day'):'Save or share PDF'}
            </Button>
            {!!error&&<T raw style={{color:palette.warning}}>{error}</T>}
            <T raw kind="card">{title} · {print.summary}</T><T raw kind="small">{totals(print,lang)}</T>
            <Lines lines={print.notes}/>
            {print.items.map(row=><View key={row.id} style={{gap:8,paddingVertical:12,borderTopWidth:1,borderTopColor:palette.separator}}>
              <T raw kind="card">{row.untimed?'':clock(row.start)+'–'+clock(row.end)+' · '}{row.title}</T>
              <T raw kind="small">{row.context}</T><Lines lines={row.details}/>
            </View>)}
          </View>
        </Sheet>;
      }
    }
  }
  return <Sheet fullScreen title={title} onClose={onClose} onBackDetail={expanded?()=>expand(undefined):undefined}>
    <View testID={'day-page-'+index} style={[style,Platform.OS==='web'&&({touchAction:'pan-y'} as object)]}
      {...(nativePan?nativePan.panHandlers:{
        onTouchStart:touchStart,onTouchEnd:touchEnd,onTouchCancel:()=>{touch.current=undefined},
      })}>
      <View style={[common.row,{gap:4}]}>
        <IconButton name="left" label={z?'前一天':'Previous day'} disabled={!prev} onPress={()=>step(-1)}/>
        <Pressable accessibilityRole="button" accessibilityLabel={z?'当天概要':'Day overview'} onPress={()=>show({kind:'notes'})}
          style={{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',gap:3}}>
          <T raw kind="card" style={{textAlign:'center'}}>{view.summary}</T>
          <T raw kind="small" style={{textAlign:'center'}}>{totals(view,lang)}</T>
        </Pressable>
        <IconButton name="right" label={z?'后一天':'Next day'} disabled={!next} onPress={()=>step(1)}/>
      </View>
      <View testID="day-actions" style={[common.wrap,{columnGap:24,rowGap:12,justifyContent:'center'}]}>
        <Button mode="plain" icon="checklist" onPress={()=>show({kind:'notes'})}>{z?'出门前':'Before you go'}</Button>
        <Button mode="plain" icon="print" onPress={()=>show({kind:'print'})}>{z?'打印预览':'Print view'}</Button>
        {undo&&<Button mode="plain" icon="reset" onPress={()=>commit(undo,true)}>{z?'撤销':'Undo'}</Button>}
      </View>
      {notices}
      {day.exampleJourney&&
        <T raw kind="small">{z?'行程示例。预订前请核实开放时间、班次和接驳。':'Example day. Check hours, departures and connections before booking.'}</T>}
      {!!retry&&<Button mode="soft" icon="reload" onPress={retry}>{z?'重新载入景点指南':'Reload sight guides'}</Button>}
      {!!error&&!overlay&&<T raw style={{color:palette.warning}}>{error}</T>}
      {view.conflicts.map(c=>{
        const repair=repairDay(source,view,c.id,lang,guides);
        return <View key={c.id} style={{gap:6,padding:12,backgroundColor:palette.warningPale,borderRadius:radius.small}}>
        <T raw style={{color:palette.warning}}>{c.message}</T>
        {repair?<Button mode="soft" onPress={()=>commit(repair.fix)}>{repair.label}</Button>:c.stop&&!!day.options.length?<Button mode="plain" onPress={()=>replace(c.stop!.id)}>{z?'更换景点':'Choose another sight'}</Button>:
          c.stop?<Button mode="plain" onPress={()=>change({kind:'remove',id:c.stop!.id})}>{z?'移除景点':'Remove visit'}</Button>:null}
      </View>})}
      <View testID="day-timeline">
        {items.map(row=>{
          const open=expanded===row.id,s=row.stop;
          const visual=s?.regionKey??s?.place;
          const gates=gateKey(s?.id??(row.id.startsWith('move:')?row.id.slice(5):''));
          const regionIndex=s?.regionKey?Number(s.regionKey.slice(-1)):undefined;
          const when=row.untimed?(z?'全天':'All day'):clock(row.start)+'–'+clock(row.end);
          return <View key={row.id} style={{borderTopWidth:1,borderTopColor:palette.separator}}>
            <Pressable testID={'day-item-'+row.id} accessibilityRole="button" accessibilityLabel={when+' · '+row.title+' · '+row.context}
              accessibilityState={{expanded:open}} aria-expanded={open} onPress={()=>expand(open?undefined:row.id)}
              style={({pressed})=>[common.row,{minHeight:68,paddingVertical:10,gap:8},stackTime&&{flexWrap:'wrap'},pressed&&{backgroundColor:palette.pale}]}>
              <View style={[{minWidth:48,gap:3},stackTime&&{width:'100%',flexDirection:'row',gap:12}]}>
                <T raw kind="label" style={{color:palette.ink,fontVariant:['tabular-nums'],fontSize:size.note}}>{row.untimed?when:clock(row.start)}</T>
                <T raw kind="small" style={{fontVariant:['tabular-nums']}}>{row.untimed?'':clock(row.end)}</T>
              </View>
              {visual?<StopArt stop={visual} style={{width:44,height:48,borderRadius:radius.small}}/>:
                <View style={{width:44,height:44,borderRadius:radius.image,backgroundColor:palette.tint,alignItems:'center',justifyContent:'center'}}>
                  <Icon name={row.mode==='flight'?'plane':row.mode==='walk'?'walk':symbols[row.kind]} size={20}/>
                </View>}
              <View style={{flex:1,gap:2}}>
                <T raw kind="card" style={{fontSize:size.body,lineHeight:21}}>{row.title}</T>
                <T raw kind="small">{row.context}</T>
              </View>
              <Icon name={open?'up':'down'} size={16}/>
            </Pressable>
            {open&&<View testID="day-item-details" style={{gap:14,padding:14,marginBottom:12,backgroundColor:palette.pale,borderRadius:radius.image}}>
              {(!row.fixed||row.waiter)&&<View style={common.wrap}>
                {!row.fixed&&<Button icon="time" mode="outline" onPress={()=>show({kind:'edit',row})}>{z?'编辑安排':'Edit item'}</Button>}
                {row.waiter&&<Button icon="translate" mode="soft" onPress={()=>show({kind:'card',value:row.waiter!,waiter:true})}>{z?'出示给服务员':'Show to waiter'}</Button>}
              </View>}
              <Lines lines={row.ideas?.length?row.details.slice(0,-row.ideas.length):row.details}/>
              {s?.guide && <Lines lines={[
                {label:z?'带孩子游览':'With children',value:s.guide.children[z?1:0]},
                {label:z?'台阶与通行':'Steps and access',value:s.guide.access[z?1:0]},
              ]}/>}
              {row.ideas?.map((idea,i)=><View key={idea.key} style={{gap:4}}>
                <Lines lines={[row.details[row.details.length-row.ideas!.length+i]!]}/>
                <Button mode="soft" icon="plus" onPress={()=>change({kind:'outing',id:idea.key})}>
                  {(z?'添加到当天':'Add to this day')+' · '+idea.stop.name}
                </Button>
              </View>)}
              {row.outing&&<Button mode="plain" icon="minus" onPress={()=>change({kind:'outing',id:row.outing!,remove:true})}>
                {z?'移除景点':'Remove visit'}
              </Button>}
              {!!row.pin&&<View style={common.wrap}>
                <Button mode="soft" icon="navigate" onPress={()=>navigate(row.pin!,row.from,row.privatePin)}>{z?'导航':'Navigate'}</Button>
                <Button mode="plain" icon="translate" onPress={()=>gates?navigate(row.pin!):driver(row.pin!)}>Show to driver</Button>
              </View>}
              {s?.url&&<Button mode="plain" icon="external" onPress={()=>openUrl(s.url!)}>{z?'参观信息':'Visitor information'}</Button>}
              {regional&&regionIndex!==undefined&&'plan' in source&&onApply&&<>
                {onMap&&<Button mode="plain" icon="map" onPress={()=>onMap(regionIndex)}>Route map</Button>}
                <RegionalOutlook plan={source.plan} index={regionIndex} day={regional} done={done??[]} bookings={reservations?.items}
                  openUrl={openUrl} onApply={onApply} onMap={pin=>navigate(pin)}/>
              </>}
            </View>}
          </View>;
        })}
      </View>
      {onAsk&&<View style={[common.wrap,{justifyContent:'center'}]}>
        <Button mode="plain" icon="message" onPress={()=>onAsk(z?'第 '+(index+1)+' 天，':'Day '+(index+1)+', ')}>{z?'问问这一天':'Ask about this day'}</Button>
        <Button mode="plain" onPress={()=>onAsk(z?'帮我调整第 '+(index+1)+' 天，':'Change day '+(index+1)+', ')}>{z?'调整这一天':'Change this day'}</Button>
      </View>}
      <View style={[common.wrap,{columnGap:16}]}>
        {!!day.options.length&&<Button mode="soft" icon="plus" onPress={()=>show({kind:'choose'})}>{z?'添加景点':'Add visit'}</Button>}
        {cityDay&&<Button mode="plain" icon="plus" onPress={()=>show({kind:'note'})}>Add note</Button>}
        {reservations&&<ReservationLink subtle context={reservations} date={day.date} onPress={()=>show({kind:'wallet'})}/>}
      </View>
      {adjust&&onApply&&<Button mode="plain" icon={regional?.kind==='free'?'minus':'plus'} onPress={()=>onApply(adjust)}>
        {regional?.kind==='free'?'Remove free day':'Add a free day after this'}
      </Button>}
      {!!cityDay?.agent?.note&&cityDay.agent.original.join()===cityDay.stops.join()&&<T raw selectable>{cityDay.agent.note}</T>}
      {'trip' in source&&cityDay?.custom?.map(note=><View key={note.id} style={common.row}>
        <View style={{flex:1}}><T raw kind="card">{note.title}</T><T raw selectable>{note.note}</T></View>
        <IconButton name="close" label="Remove note" onPress={()=>commit({...source,trip:removeCustomItemFromDay(source.trip,index,note.id)})}/>
      </View>)}
      <T raw kind="small">{z?'当地时间与每人预算均为估算，住宿另计。':'Estimated local times and per-person costs, excluding hotels.'}</T>
    </View>
    {layerAt(0)}
  </Sheet>;
}
