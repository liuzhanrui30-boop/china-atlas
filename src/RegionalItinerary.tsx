import {useState} from 'react';
import {Image,Pressable,View} from 'react-native';
import {formatDate,formatDayTitle,chinaDate} from './planner';
import {tripRange} from './dates';
import {useLanguage,useTranslate} from './language';
import {nightLabel,groupLabel} from './CostSummary';
import {modeText,areaName,baseName,dayLabel,regionalDays,regionalGuide,regionalStays,timeHint,trainsFor,
  transferMode,visitName,type RegionalPreferences,type RegionalDay} from './regionPlan';
import {money,regionEstimate} from './regionBudget';
import {arrival,rideNote,routeHubs,transferList} from './regionArrival';
import {accessFor} from './regionAccess';
import {regionalTasks} from './regionTasks';
import {RegionalMap} from './RegionalMap';
import {images} from './regionMedia';
import {StayCard} from './StayCard';
import {addressKey,type LocalAddresses} from './regionStore';
import {LocalMedia} from './LocalMedia';
import {Navigate} from './Navigate';
import {plans} from './visit';
import {stayUrl} from './services';
import {common,Button,GroupedList,Icon,IconButton,ListRow,Panel,palette,Sheet,T,type IconName} from './ui';

type ActionProps={
  plan:RegionalPreferences;
  addresses?:LocalAddresses;
  openUrl:(url:string)=>void;
  onCopy:(text:string)=>void;
  onShow:(en:string,zh:string)=>void;
};
type Wayfinding={index:number;from?:string};
export function StopNavigator({plan,index,openUrl,onCopy,onClose,from}:Pick<ActionProps,'plan'|'onCopy'|'openUrl'>&Wayfinding&{onClose:()=>void}){
  const {stops}=regionalGuide(plan.id);
  return <Navigate address={stops[index]!.pin} {...{openUrl,onCopy,onClose,from}}/>;
}

export function TravelNotes({plan,openUrl,onCopy,day}:Pick<ActionProps,'plan'|'openUrl'|'onCopy'>&{day?:RegionalDay}){
  const lang=useLanguage(),zh=lang==='zh';
  const [target,directions]=useState<string>();
  const hubs=routeHubs(plan,day);
  const rail=hubs.length?trainsFor(plan.id):undefined;
  const changes=day?[]:transferList(plan,lang);
  return <Panel style={{gap:10}}>
    <T kind="card">{day?.kind==='transfer'?'On arrival':'Getting around'}</T>
    {changes.map(s=><T key={s} raw kind="label">{s}</T>)}
    <T raw>{rideNote(plan,lang,day)}</T>
    {!!hubs.length&&<T raw kind="small">{zh?'站名供搜索参考。导航前请对照订单，确认站点、方向和航站楼。':'These are search suggestions. Match the station, direction and terminal to your ticket before navigating.'}</T>}
    {hubs.map(s=>{
      const name=s.split(' · ').pop()!;
      return <View key={s} style={[common.row,{minHeight:44,gap:4}]}>
        <T raw selectable kind="card" style={{flex:1,fontSize:15,lineHeight:21}}>{s}</T>
        <IconButton name="copy" label={(zh?'复制站名 ':'Copy stop ')+s} onPress={()=>onCopy(name)}/>
        <IconButton name="navigate" label={(zh?'导航到 ':'Directions to ')+s} onPress={()=>directions(name)}/>
      </View>;
    })}
    {rail&&<Button mode="soft" icon="train" onPress={()=>openUrl(rail)}>{plan.id==='tw'?'Taiwan Railway':'Trains on 12306'}</Button>}
    {target&&<Navigate {...{onCopy,openUrl}} onClose={()=>directions(undefined)} address={target}/>}
  </Panel>;
}

const symbols:Record<RegionalDay['kind'],IconName>={arrive:'plane',leave:'plane',transfer:'train',visit:'pin',free:'weather'};
export function RegionalTimeline({plan,onDay}:{plan:RegionalPreferences;onDay:(index:number)=>void}){
  const lang=useLanguage(),zh=lang==='zh';
  const guide=regionalGuide(plan.id);
  const days=regionalDays(plan);
  const today=chinaDate();
  return <Panel style={{gap:0,paddingVertical:4}}>
    {days.map((day,i)=>{
      const stop=guide.stops[day.picks[0]!];
      const change=day.kind==='transfer'?transferMode(plan.id,day.base,day.end):undefined;
      const mode=change??stop?.mode;
      const icon=change==='road'?'route':change==='flight'?'plane':symbols[day.kind];
      const title=dayLabel(guide,day,lang);
      return <Pressable key={day.date} accessibilityRole="button" onPress={()=>onDay(i)}
        accessibilityLabel={formatDayTitle(i,day.date,lang)+' · '+title}
        style={({pressed})=>[common.row,{paddingVertical:14,gap:11,borderTopWidth:i===0?0:1,borderTopColor:palette.separator},pressed&&{opacity:.64}]}>
        {stop?<Image source={images[stop.key]!.source} style={{width:54,height:64,borderRadius:13}}/>:
          <View style={{width:54,height:52,borderRadius:13,backgroundColor:palette.pale,alignItems:'center',justifyContent:'center'}}>
            <Icon name={icon} size={22} color={palette.soft}/>
          </View>}
        <View style={{flex:1,gap:3}}>
          <T kind="label" raw style={{color:today===day.date?palette.success:palette.green}}>
            {today===day.date?(zh?'今天 · ':'Today · '):''}{zh?'第 '+(i+1)+' 天':'Day '+(i+1)} · {formatDate(day.date,false,lang)}
          </T>
          <T raw kind="card">{title}</T>
          {!!mode&&<T kind="small">{modeText[mode]}</T>}
          {i<days.length-1&&<T raw kind="small">{zh?'住在 ':'Sleep in '}{baseName(guide.data.bases[day.end]!,lang)}</T>}
        </View>
        <Icon name="chevron" size={16} color={palette.muted}/>
      </Pressable>;
    })}
  </Panel>;
}

export function RegionalDaySheet({plan,addresses,dayIndex,openUrl,onCopy,onShow,onClose,onChange,onMap}:ActionProps&{
  dayIndex:number;onClose:()=>void;onChange:(p:RegionalPreferences)=>void;onMap:(i:number)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const [nav,navigate]=useState<Wayfinding>();
  const guide=regionalGuide(plan.id);
  const {data,stops,region}=guide;
  const days=regionalDays(plan);
  const d=days[dayIndex]!;
  const stay=data.bases[d.end]!;
  const local=arrival(plan.id,d.end,lang);
  const tonight=regionalStays(days).find(s=>s.checkIn<=d.date&&d.date<s.checkOut);
  const hotel=tonight&&addresses?.[addressKey(tonight)];
  const prev=days[dayIndex-1];
  const extraIndex=d.kind==='free'?prev?.picks.at(-1):d.picks.at(-1);
  const changeStay=()=>{
    if(extraIndex===undefined)return;
    const extra=d.kind==='free'?plan.extra.filter(i=>i!==extraIndex):[...plan.extra,extraIndex];
    onChange({...plan,extra});
  };
  return <Sheet title={formatDayTitle(dayIndex,d.date,lang)} onClose={onClose}>
    {d.kind!=='visit'&&<Panel>
      <T kind="heading" raw>{dayLabel(guide,d,lang)}</T>
      {d.kind==='transfer'&&<T kind="label">{modeText[transferMode(plan.id,d.base,d.end)]}</T>}
      {d.kind==='arrive'&&<T raw>{zh?'先寄放行李，确认酒店入口和明天的集合点。今天不安排定时门票。':'Drop your bags, check the hotel entrance and confirm tomorrow’s pickup. Leave today free of timed tickets.'}</T>}
      {d.kind==='leave'&&<T raw>{zh?'留出退房、取行李、安检和换乘时间。':'Allow time for checkout, luggage, connections and security.'}</T>}
      {d.kind==='free'&&<T raw>{zh?'留给休息、天气变化或临时发现。想删去这一天，可在下方调整。':'Keep this day for rest, a change in weather or a local discovery.'}</T>}
      {d.kind==='transfer'&&<T raw>{zh?'退房后带行李前往下一站。请先核实当日车次、中转和末段交通。':'Check out and take your bags to the next base. Confirm the service, connections and final local ride for this date.'}</T>}
    </Panel>}
    {d.picks.map((index,i)=>{
      const spot=stops[index]!,name=visitName(spot,lang);
      const access=accessFor(spot.key,d.date,lang);
      const visitor=access?.url??spot.partner?.url;
      return <Panel key={index} style={{gap:11}}>
        <T kind="label">{timeHint(spot,i)} · {modeText[spot.mode]}</T>
        <T raw kind="heading">{name}</T>
        <T raw>{zh?spot.zh:spot.en}</T>
        <T raw kind="small">{access?(zh?'建议 2–4 小时 · ':'Allow 2–4 hours · ')+access.detail:plans[spot.type]![zh?1:0]}</T>
        <View style={{borderRadius:14,padding:13,gap:6,backgroundColor:palette.pale}}>
          <T kind="small">Check the entrance against your ticket</T>
          <T raw kind="card" selectable>{spot.pin}</T>
          <View style={common.wrap}>
            <Button icon="navigate" onPress={()=>navigate({index,from:i>0?stops[d.picks[i-1]!]!.pin:undefined})}>Directions</Button>
            <Button mode="plain" onPress={()=>{onClose();onShow(spot.name,spot.pin)}}>Show in Chinese</Button>
          </View>
        </View>
        <View style={common.wrap}>
          <Button mode="plain" icon="map" onPress={()=>onMap(index)}>Route map</Button>
          <Button mode="plain" icon="external" onPress={()=>openUrl(spot.location.url)}>Local guide</Button>
        </View>
        {!!visitor&&visitor!==spot.location.url&&<Button mode="soft" icon="external" onPress={()=>openUrl(visitor)}>Visitor information</Button>}
        <LocalMedia id={spot.key}/>
      </Panel>;
    })}
    {(d.kind==='arrive'||d.kind==='transfer'||d.kind==='leave'||dayIndex===0&&d.kind==='visit'||d.picks.some(i=>stops[i]!.mode==='k'))&&
      <TravelNotes {...{plan,openUrl,onCopy}} day={d}/>}
    {d.kind!=='leave'&&d.kind!=='visit'&&<Panel style={{gap:6}}>
      <T kind="label">{plan.id==='xz'?'Take it easy':'If you have time'}</T>
      <T raw>{local.walk}</T>
      <T kind="small">{region.signatureFood}</T>
    </Panel>}
    {dayIndex<days.length-1&&<Panel style={{gap:6}}>
      <T kind="label">Tonight</T>
      <T raw kind="card">{baseName(stay,lang)} · {areaName(stay,lang)}</T>
      {hotel?<><T raw selectable>{hotel}</T>
        <Button mode="soft" icon="translate" onPress={()=>{onClose();onShow('Please take me to this hotel.','麻烦送我到这家酒店。\n'+hotel)}}>Show to driver</Button>
      </>:<T raw selectable>{stay.zh} · {stay.areaZh}</T>}
    </Panel>}
    {d.kind==='visit'&&d.base!==d.end&&<Panel style={{gap:5}}>
      <T kind="label">On arrival</T><T raw>{local.ride}</T>
    </Panel>}
    {extraIndex!==undefined&&<Button mode="soft" icon={d.kind==='free'?'minus':'plus'} onPress={changeStay}>
      {d.kind==='free'?'Remove free day':'Add a free day after this'}
    </Button>}
    {nav&&<StopNavigator {...{plan,openUrl,onCopy,...nav}} onClose={()=>navigate(undefined)}/>}
  </Sheet>;
}

export function RegionalMapView({plan,openUrl,onCopy,onShow,active,onPick,onDay}:ActionProps&{
  active:number;onPick:(i:number,fromList?:boolean)=>void;onDay:(i:number)=>void;
}){
  const [nav,navigate]=useState(false);
  const lang=useLanguage(),zh=lang==='zh';
  const {stops}=regionalGuide(plan.id);
  const days=regionalDays(plan);
  const dayIndex=days.findIndex(d=>d.picks.includes(active));
  const day=days[dayIndex]!;
  const prior=day.picks[day.picks.indexOf(active)-1];
  const focus=stops[active]!;
  return <>
    <Panel style={{gap:12}}>
      <RegionalMap {...{plan,active,onPick}}/>
      <View style={common.row}>
        <Image source={images[focus.key]!.source} style={{width:53,height:58,borderRadius:13}}/>
        <View style={{flex:1,gap:3}}>
          <T raw kind="label">{formatDayTitle(dayIndex,day.date,lang)}</T>
          <T raw kind="card">{visitName(focus,lang)}</T>
        </View>
        <IconButton round name="chevron" label="Day details" onPress={()=>onDay(dayIndex)}/>
      </View>
      <T raw style={{fontSize:15,lineHeight:21}}>{zh?focus.zh:focus.en}</T>
      <T raw selectable kind="card">{focus.pin}</T>
      <View style={common.wrap}>
        <Button icon="navigate" onPress={()=>navigate(true)}>Directions</Button>
        <Button mode="plain" onPress={()=>onShow(focus.name,focus.pin)}>Show in Chinese</Button>
      </View>
    </Panel>
    <GroupedList>
      {plan.order.map((index,i)=><ListRow key={index} title={visitName(stops[index]!,lang)} subtitle={stops[index]!.pin}
        leading={<View style={{width:31,height:31,backgroundColor:active===index?palette.green:palette.tint,borderRadius:16,alignItems:'center',justifyContent:'center'}}>
          <T kind="label" style={{color:active===index?'#fff':palette.green}}>{i+1}</T>
        </View>} onPress={()=>onPick(index,true)}/>)}
    </GroupedList>
    <TravelNotes {...{plan,openUrl,onCopy}}/>
    {nav&&<StopNavigator {...{plan,index:active,openUrl,onCopy}} from={prior===undefined?undefined:stops[prior]!.pin} onClose={()=>navigate(false)}/>}
  </>;
}

export function RegionalHotels({plan,addresses,onAddress,openUrl,onShow,onSettings}:Pick<ActionProps,'plan'|'addresses'|'openUrl'|'onShow'>&{
  onSettings:()=>void;onAddress?:(key:string,value:string)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {data,stops,region}=regionalGuide(plan.id);
  const days=regionalDays(plan),stays=regionalStays(days);
  const {rooms,nightly,currency,requiresQuote}=regionEstimate(plan,days);
  return <>
    {requiresQuote&&<Panel style={{gap:8}}>
      <T kind="card">Tour quote needed</T>
      <T raw>{zh?data.tipZh:data.tip}</T>
      <T raw kind="small">{zh?'请旅行社书面确认每晚酒店和接送是否含在报价中。':'Ask the operator to confirm which hotels and transfers are included before reserving anything separately.'}</T>
      <Button mode="soft" icon="external" onPress={()=>openUrl(data.reference.url)}>{zh?data.reference.zh:data.reference.en}</Button>
    </Panel>}
    {stays.length===0&&<Panel>
      <T kind="card">Day trip</T>
      <T raw>{zh?'目前是当天往返，无需订房。可以在行程里加一天，或为抵达和离开预留时间。':'You leave the same day. Add a free day or leave both travel days clear to include accommodation.'}</T>
      <Button mode="soft" icon="calendar" onPress={onSettings}>Dates & budget</Button>
    </Panel>}
    {stays.map(s=>{
      const base=data.bases[s.base]!;
      const focus=stops[plan.order.find(i=>stops[i]!.base===s.base)??plan.order[0]!]!;
      const key=addressKey(s),address=addresses?.[key]??'';
      const link=stayUrl(base.en+', '+region.name,s.checkIn,s.checkOut,plan.people,rooms);
      return <Panel key={s.checkIn} style={{gap:11}}>
        <View style={common.row}>
          <Image source={images[focus.key]!.source} style={{width:58,height:65,borderRadius:14}}/>
          <View style={{gap:3,flex:1}}>
            <T kind="label" raw>{baseName(base,lang)} · {nightLabel(s.nights,zh)}</T>
            <T kind="card" raw>{areaName(base,lang)}</T>
          </View>
        </View>
        <T raw selectable>{base.zh} · {base.areaZh}</T>
        <T raw kind="small">{tripRange(s.checkIn,s.checkOut,lang)} · {groupLabel(plan.people,zh)} · {rooms}{zh?' 间':rooms===1?' room':' rooms'}</T>
        <T raw kind="small">{arrival(plan.id,s.base,lang).ride}</T>
        {!requiresQuote&&<T raw kind="card">{money(currency,nightly)}{zh?' / 间夜':' / room per night'}</T>}
        {!requiresQuote&&(link?<Button mode="soft" icon="external" onPress={()=>openUrl(link)}>Search on Booking.com</Button>:
          <Button mode="soft" icon="calendar" onPress={onSettings}>Update travel dates</Button>)}
        {!address&&<Button mode="plain" icon="translate" onPress={()=>onShow('I am looking for accommodation around here.',base.zh+' · '+base.areaZh)}>Show area in Chinese</Button>}
        {onAddress&&<StayCard key={key+address} value={address} save={v=>onAddress(key,v)}
          show={v=>onShow('Please take me to this hotel.','麻烦送我到这家酒店。\n'+v)}/>}
      </Panel>;
    })}
    {!!stays.length&&<T raw kind="small">{onAddress?(zh?'酒店地址只存在这台设备，分享和旅伴同步均不包含。':'Hotel addresses stay on this device and are excluded from shares, exports and team sync.'):
      (zh?'将路线保存到行程后，可以添加酒店地址并离线出示给司机。':'Save this trip to add private hotel addresses and show them to drivers offline.')}</T>}
    {!requiresQuote&&stays.length>0&&<T raw kind="small">{zh?'均为住宿片区和估算。外部搜索会带上城市、日期和成人房间数。下单前请确认实际片区、客人证件、入住时间、税费及退改规则。':
      'Prices are estimates. External searches include the destination, dates, adults and rooms. Confirm the neighborhood, ID requirements, check-in, taxes and cancellation terms with the property.'}</T>}

  </>;
}

export function RegionalPrep({plan,onHelp,done,toggle,openUrl,stays,download,onDay}:Pick<ActionProps,'plan'|'openUrl'>&{
  onHelp:(topic:'visa'|'Payments'|'Connectivity'|'Transport')=>void;
  done:string[];toggle:(id:string)=>void;stays:()=>void;download:()=>void;onDay:(i:number)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const tasks=regionalTasks(plan,lang),today=chinaDate();
  const past=regionalDays(plan).at(-1)!.date<today;
  const first=tasks.find(task=>!done.includes(task.id));
  const [expanded,expand]=useState<string>();
  const selected=expanded??first?.id;
  return <Panel style={{gap:13}}>
    <View style={common.row}>
      <T kind="heading" style={{flex:1}}>{past?'Past trip':first?'Before you go':'Ready to go'}</T>
      <T raw kind="card">{done.length} / {tasks.length}</T>
    </View>
    <View style={{height:6,backgroundColor:palette.pale,borderRadius:12}}>
      <View style={{height:6,backgroundColor:palette.success,borderRadius:12,width:(100*done.length/tasks.length+'%') as `${number}%`}}/>
    </View>
    <T raw kind="small">{zh?'日期是建议检查时间，实际放票以官方为准。保存路线后，勾选会保留在这台设备。':
      'Dates are suggested check-ins, not ticket release dates. Save the route to keep progress on this device.'}</T>
    {tasks.map(task=>{
      const checked=done.includes(task.id);
      const open=task.id===selected;
      return <View key={task.id} style={{gap:6,borderTopWidth:1,borderTopColor:palette.separator,paddingTop:10}}>
        <View style={[common.row,{gap:4}]}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{checked}} aria-checked={checked}
            accessibilityLabel={task.name} onPress={()=>{toggle(task.id);expand(undefined)}}
            style={{width:44,height:46,alignItems:'center',justifyContent:'center',marginLeft:-9}}>
            <View style={{width:24,height:24,borderRadius:13,borderWidth:1.5,alignItems:'center',justifyContent:'center',
              backgroundColor:checked?palette.success:'#fff',borderColor:checked?palette.success:'#a2afc0'}}>
              {checked&&<Icon name="check" color="#fff" size={17}/>}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} aria-expanded={open}
            style={[common.row,{flex:1,minHeight:49}]} onPress={()=>expand(open?'':task.id)}>
            <View style={{flex:1}}>
              <T raw kind="label" style={{color:checked?palette.success:!past&&task.due<=today?palette.warning:palette.green}}>
                {checked?t('Done'):!past&&task.due<=today?t('Check now'):formatDate(task.due,false,lang)}
              </T>
              <T raw kind="card" style={{fontSize:16,lineHeight:22,color:checked?palette.muted:palette.ink}}>{task.name}</T>
            </View>
            <Icon name={open?'up':'down'} color={palette.muted} size={17}/>
          </Pressable>
        </View>
        {open&&<View style={{paddingLeft:37,gap:5}}>
          <T raw style={{fontSize:15,lineHeight:22}}>{task.detail}</T>
          {!!task.url&&<Button mode="plain" style={{alignSelf:'flex-start'}} icon="external" onPress={()=>openUrl(task.url!)}>{task.label??'Local guide'}</Button>}
          {task.id.startsWith('entry-')&&<Button mode="soft" icon="globe" onPress={()=>onHelp('visa')}>Visa & transit</Button>}
          {task.id.startsWith('connect-')&&!['mo','hk','tw'].includes(plan.id)&&<View style={common.wrap}>
            <Button mode="soft" icon="wallet" onPress={()=>onHelp('Payments')}>Payments</Button>
            <Button mode="soft" icon="globe" onPress={()=>onHelp('Connectivity')}>Mobile data</Button>
          </View>}
          {task.id.startsWith('rides-')&&!['mo','hk','tw','xz'].includes(plan.id)&&<Button mode="soft" icon="train" onPress={()=>onHelp('Transport')}>Transport tips</Button>}
          {task.stays&&<Button mode="soft" icon="bed" onPress={stays}>View stays</Button>}
          {task.pick!==undefined&&<Button mode="soft" icon="ticket" onPress={()=>onDay(regionalDays(plan).findIndex(d=>d.picks.includes(task.pick!)))}>Visit details</Button>}
          {task.id.startsWith('offline-')&&<Button mode="soft" icon="download" onPress={download}>Download route</Button>}
        </View>}
      </View>;
    })}
  </Panel>;
}
