import {displayDate} from './dateText';
import {useRef,useState} from 'react';
import {Platform,Pressable,TextInput,View} from 'react-native';
import {wayfinding} from './wayfinding';
import {GatePicker} from './GatePicker';
import {TransportFinder} from './TransportFinder';
import {documentReason,numberWarning} from './backupText';
import {bookingStyle} from './BookingArt';
import {bookingAgenda,bookingKinds,bookingTime,checkedBooking,type Booking,type BookingContext,type BookingKind} from './bookings';
import {useLanguage} from './language';
import {chinaDate,formatDate} from './planner';
import {Button,common,Icon,IconButton,palette,Sheet,T} from './ui';

export function BookingEditor({context,initial,date,close,onSave}:{
  context:BookingContext;initial?:Booking;date?:string;close:()=>void;onSave:(item:Booking)=>boolean;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {items,days}=context;
  const [kind,choose]=useState<BookingKind>(initial?.kind??'train');
  const [title,name]=useState(initial?.title??'');
  const [address,place]=useState(initial?.address??'');
  const [index,select]=useState(()=>{
    const focus=initial?.date??date??chinaDate();
    const i=days.findIndex(d=>d.date===focus);
    return i>=0?i:initial?-1:0;
  });
  const [time,changeTime]=useState(initial?.time??'');
  const [end,changeEnd]=useState(initial?.end??'');
  const [overnight,confirmNight]=useState(!!initial?.overnight);
  const [error,warn]=useState('');
  const [discard,setDiscard]=useState(false);
  const [gates,selectGate]=useState(false);
  const [stations,lookup]=useState(false);
  const [picking,showDays]=useState(false);
  const [fill,usedIdea]=useState(false);
  const [touched,changed]=useState(false);
  const id=useRef(initial?.id??('b-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)));
  const day=days[index];
  const start=bookingTime(time),until=bookingTime(end);
  const next=!!start&&!!until&&until<start;
  const parsed=day&&start?checkedBooking({id:id.current,date:day.date,dayKey:day.key,title,kind,time:start,
    ...(end.trim()&&{end:until??''}),...(next&&overnight&&{overnight:true}),...(address.trim()&&{address}),
    ...(initial?.done&&initial.date===day.date&&initial.time===start&&{done:true})}):undefined;
  const other=items.filter(b=>b.id!==initial?.id);
  const collision=parsed&&bookingAgenda([...other,parsed],days).rows.find(r=>r.item.id===parsed.id)?.conflicts[0];
  const overlap=other.find(b=>b.id===collision);
  function dirty(){warn('');changed(true)}
  function changeDate(i:number){
    if(days[i]?.date!==day?.date&&fill){place('');name('');usedIdea(false)}
    select(i);dirty();showDays(false);
  }
  function save(){
    if(!day)return warn(zh?'请选择当前行程中的一天。':'Choose a date in this trip.');
    if(documentReason(title)||documentReason(address))return warn(numberWarning(zh));
    if(!title.trim())return warn(zh?'请填写名称。':'Add a title.');
    if(!start||end.trim()&&!until)return warn(zh?'请用 09:30 或 0930 格式填写时间。':'Enter a time like 09:30, 0930 or 2 pm.');
    if(until===start)return warn(zh?'结束时间需与开始时间不同。':'Choose a different end time.');
    if(next&&!overnight)return warn(zh?'请确认是次日结束，或更正时间。':'Confirm the next day or adjust the end time.');
    if(!parsed)return warn(zh?'请移除网址、私人号码或证件信息。':'Remove links, personal numbers or document details.');
    if(!onSave(parsed))warn(zh?'未能保存，请检查本机存储。':'Could not save. Check device storage.');
  }
  const heading=initial?(zh?'编辑时间':'Edit reservation'):(zh?'记下预订':'Add reservation');
  if(gates)return <GatePicker address={address} onClose={()=>selectGate(false)} onPick={s=>{
    dirty();place(s);selectGate(false);
  }}/>;
  if(stations)return <TransportFinder onClose={()=>lookup(false)}
    onPick={(hub,address)=>{
      dirty();place(address);usedIdea(false);
      if(!title.trim())name((hub.kind==='air'&&hub.code?hub.code+' · ':'')+(zh?hub.zh:hub.en));
      choose(hub.kind==='air'?'flight':hub.kind==='rail'?'train':'other');lookup(false);
    }}/>;
  if(discard)return <Sheet title={zh?'放弃更改？':'Discard changes?'} onClose={()=>setDiscard(false)} compact>
    <Button onPress={()=>setDiscard(false)}>{zh?'继续编辑':'Keep editing'}</Button>
    <Button mode="plain" onPress={close}>{zh?'放弃更改':'Discard changes'}</Button>
  </Sheet>;
  if(picking)return <Sheet title={zh?'选择日期':'Choose date'} onClose={()=>showDays(false)}>
    {days.map((d,i)=><Pressable key={d.date} accessibilityRole="button" aria-pressed={i===index}
      style={[common.row,{padding:12,borderRadius:16,backgroundColor:i===index?palette.tint:palette.paper}]} onPress={()=>changeDate(i)}>
      <View style={{flex:1,gap:3}}><T kind="label" raw>{formatDate(d.date,true,lang)}</T><T raw kind="card">{d.name}</T></View>
      <Icon name={i===index?'check':'chevron'}/>
    </Pressable>)}
  </Sheet>;
  const timeField=(isEnd:boolean)=>{
    const label=isEnd?(zh?'结束（选填）':'End (optional)'):(zh?'开始时间':'Start time');
    const setter=isEnd?changeEnd:changeTime;
    return <View style={{flex:1,minWidth:98,gap:8}}>
      <T raw kind="label" style={{color:palette.soft}}>{label}</T>
      <TextInput style={[common.input,{backgroundColor:palette.paper,borderRadius:16,fontSize:20,fontVariant:['tabular-nums'],minHeight:50}]}
        accessibilityLabel={label} placeholder={isEnd?'11:00':'09:30'} placeholderTextColor={palette.muted} value={isEnd?end:time}
        maxLength={12} inputMode="numeric" autoCorrect={false} autoComplete="off"
        onChangeText={v=>{dirty();setter(v);confirmNight(false)}}
        onBlur={()=>{const v=isEnd?until:start;if(v)setter(v)}}/>
    </View>;
  };
  return <Sheet title={heading} onClose={()=>touched?setDiscard(true):close()} detail={zh?'中国时间 · UTC+8':'China time · UTC+8'} compact footer={<>
      {!!error&&<View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{error}</T></View>}
      <Button icon="check" style={{alignSelf:'stretch',minHeight:49}} onPress={save}>{zh?'保存时间':'Save reservation'}</Button>
  </>}>
    <View style={[common.row,{backgroundColor:palette.paper,padding:4,gap:2,borderRadius:16}]}>
      <IconButton name="left" label="Previous day" disabled={index<=0} onPress={()=>changeDate(index-1)}/>
      <Pressable accessibilityRole="button" onPress={()=>showDays(true)} style={{flex:1,gap:2,minHeight:48,justifyContent:'center',alignItems:'center'}}>
        <View style={[common.row,{gap:4}]}>
          <T raw kind="label" style={{flexShrink:1}}>{day?formatDate(day.date,true,lang):zh?'选择新日期':'Choose a new day'}</T>
          <Icon name="down" size={14}/>
        </View>
        {!!day&&<T raw style={{fontWeight:'600',fontSize:15,lineHeight:20,textAlign:'center'}}>{day.name}</T>}
      </Pressable>
      <IconButton name="right" label="Next day" disabled={index===days.length-1} onPress={()=>changeDate(index+1)}/>
    </View>
    {!!initial&&initial.dayKey!==days.find(d=>d.date===initial.date)?.key&&<T raw kind="small" style={{color:palette.warning}}>
      {zh?'原定于 '+displayDate(initial.date,lang)+'。请按实际订单核对日期和地点。':'Originally '+displayDate(initial.date,lang)+'. Check the date and place against your confirmation.'}
    </T>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      {bookingKinds.map(k=>{
        const active=kind===k,style=bookingStyle[k];
        return <Pressable key={k} accessibilityRole="button" aria-pressed={active}
          onPress={()=>{dirty();choose(k)}} style={({pressed})=>[common.row,{justifyContent:'center',gap:4,
            flexBasis:'30%',flexGrow:1,borderRadius:16,padding:4,minHeight:44,backgroundColor:active?palette.accentFill:palette.paper,opacity:pressed?.77:1}]}>
          <Icon name={style.icon} size={16} color={active?palette.onPhoto:palette.accent}/>
          <T raw kind="label" style={{flexShrink:1,color:active?palette.onPhoto:palette.ink}}>{style[lang]}</T>
        </Pressable>;
      })}
    </View>
    <View style={{gap:8}}>
      <T raw kind="label" style={{color:palette.soft}}>{zh?'名称':'Title'}</T>
      <TextInput style={[common.input,{backgroundColor:palette.paper,borderRadius:16,fontSize:16,minHeight:49}]} maxLength={80}
        value={title} accessibilityLabel={zh?'预订名称':'Reservation title'} placeholderTextColor={palette.muted} autoComplete="off"
        placeholder={kind==='train'?(zh?'车次或路线':'Train number or route'):(zh?'名称，如故宫博物院':'e.g. Palace Museum')}
        onChangeText={v=>{dirty();usedIdea(false);name(v)}}/>
      {!title&&!!day?.ideas?.length&&<View style={{gap:4}}>
        {day.ideas.map((idea,i)=><Pressable key={i} accessibilityRole="button" onPress={()=>{
          dirty();name(idea.title);choose(idea.kind);if(!address)place(idea.address??'');usedIdea(!address);
        }} style={[common.row,{gap:8,minHeight:44,paddingVertical:8}]}>
          <Icon name="plus" size={16}/><T raw kind="label" style={{flexShrink:1}}>{idea.title}</T>
        </Pressable>)}
      </View>}
    </View>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
      {timeField(false)}{timeField(true)}
    </View>
    {next&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:overnight}} aria-checked={overnight} onPress={()=>{dirty();confirmNight(!overnight)}}
      style={[common.row,{minHeight:44}]}><Icon name={overnight?'done':'time'}/>
      <T raw kind="label">{zh?'次日 '+until+' 结束':'Ends the next day at '+until}</T>
    </Pressable>}
    <View style={{gap:8}}>
      <T raw kind="label" style={{color:palette.soft}}>{zh?'地址或集合点（选填）':'Place or meeting point (optional)'}</T>
      <TextInput style={[common.input,{backgroundColor:palette.paper,borderRadius:16,fontSize:16,minHeight:49}]}
        autoComplete="off" maxLength={160} value={address} placeholderTextColor={palette.muted}
        accessibilityLabel={zh?'地址或集合点':'Place or meeting point'} placeholder={zh?'可粘贴中文地址':'Paste a Chinese address'}
        onChangeText={v=>{dirty();usedIdea(false);place(v)}}/>
    </View>
    {!!wayfinding(address,zh)?.choice&&<Button mode="soft" icon="ticket" onPress={()=>selectGate(true)}>
      {zh?'对照票面选入口':'Match your ticket'}
    </Button>}
    {(kind==='flight'||kind==='train'||kind==='other')&&<Button mode="soft" icon="search" onPress={()=>lookup(true)}>
      {zh?'查找车站或机场':'Find a station or airport'}
    </Button>}
    {overlap&&<T raw kind="small" style={{color:palette.warning}}>{zh?'时间重叠 · ':'Overlaps with '}{overlap.time} · {overlap.title}</T>}
    <T raw kind="small">{Platform.OS==='android'?(zh?'可随行程备份。请勿填写身份证件、支付信息或订单号。':'May be backed up with your trip. Leave out ID numbers, payment details and booking codes.'):
      zh?'默认仅存于本机。请勿填写身份证件、支付信息或订单号。':'Local unless you back up bookings. Leave out ID numbers, payment details and booking codes.'}</T>

  </Sheet>;
}
