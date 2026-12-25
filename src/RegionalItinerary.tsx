import {cities} from './catalog';
import {VisitNotices} from './VisitNotices';
import {regionalVisits} from './notices';
import {GovernmentNote} from './GovernmentNote';
import {useState} from 'react';
import {Platform,Pressable,View} from 'react-native';
import {formatDate,formatDayTitle,chinaDate} from './planner';
import {displayDate,tripRange} from './dates';
import {toChinese,useLanguage,useTranslate} from './language';
import {chineseReady,loadChinese} from './dictionary';
import {nightLabel,groupLabel} from './CostSummary';
import {areaName,baseName,dayLabel,regionalDays,regionalGuide,regionalStays,trainsFor,
  transferMode,visitName,type RegionalPreferences,type RegionalDay} from './regionPlan';
import {money,regionEstimate} from './regionBudget';
import {arrival,rideNote,routeHubs,transferList} from './regionArrival';
import {ProgressDial} from './Postcard';
import {bookingId,regionalTasks} from './regionTasks';
import {distanceText,separation} from './mapMeasure';
import {RegionalMap} from './RegionalMap';
import {StopArt} from './StopArt';
import {StayCard} from './StayCard';
import {addressKey,type LocalAddresses} from './regionStore';
import {Navigate} from './Navigate';
import {stayUrl,railLinks} from './partnerLinks';
import {PartnerButton,partners} from './PartnerButton';
import {common,Button,Chip,GroupedList,Icon,IconButton,ListRow,Panel,palette,radius,T,PhotoShade,type IconName} from './ui';

type ActionProps={
  plan:RegionalPreferences;
  addresses?:LocalAddresses;
  openUrl:(url:string)=>void;
  onCopy:(text:string)=>void;
  onShow:(en:string,zh:string)=>void;
};
type Wayfinding={index:number;from?:string};
export function StopNavigator({plan,index,openUrl,onClose,from}:Pick<ActionProps,'plan'|'openUrl'>&Wayfinding&{onClose:()=>void}){
  const {stops}=regionalGuide(plan.id);
  return <Navigate address={stops[index]!.pin} {...{openUrl,onClose,from}}/>;
}

export function TravelNotes({plan,openUrl,onCopy,day}:Pick<ActionProps,'plan'|'openUrl'|'onCopy'>&{day?:RegionalDay}){
  const lang=useLanguage(),zh=lang==='zh';
  const [target,directions]=useState<string>();
  const hubs=routeHubs(plan,day);
  const rail=hubs.length?trainsFor(plan.id):undefined;
  const changes=day?[]:transferList(plan,lang);
  const [travelDate,selectDate]=useState<string>();
  const bases=regionalGuide(plan.id).data.bases;
  const trains=partners.hasTrains&&rail===railLinks.train?(day?[day]:regionalDays(plan)).flatMap(d=>{
    if(d.kind!=='transfer'||transferMode(plan.id,d.base,d.end)!=='rail')return [];
    const from=bases[d.base]!,to=bases[d.end]!;
    const link=partners.train(from.en,to.en,d.date);
    return link?[{date:d.date,link,route:baseName(from,lang)+' → '+baseName(to,lang)}]:[];
  }):[];
  const selected=trains.find(item=>item.date===travelDate)??trains[0];
  return <Panel style={{gap:12}}>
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
    {trains.length>1&&<View style={common.wrap}>{trains.map(item=>
      <Chip key={item.date} label={displayDate(item.date,lang)} selected={selected===item} onPress={()=>selectDate(item.date)}/>
    )}</View>}
    {selected&&<>
      <T raw kind="small">{selected.route+' · '+displayDate(selected.date,lang)}</T>
      <PartnerButton link={selected.link} openUrl={openUrl}/>
    </>}
    {target&&<Navigate openUrl={openUrl} onClose={()=>directions(undefined)} address={target}/>}
  </Panel>;
}

const symbols:Record<RegionalDay['kind'],IconName>={arrive:'plane',leave:'plane',transfer:'train',visit:'pin',free:'weather'};
export function RegionalTimeline({plan,onDay}:{plan:RegionalPreferences;onDay:(index:number)=>void}){
  const lang=useLanguage(),zh=lang==='zh';
  const guide=regionalGuide(plan.id);
  const days=regionalDays(plan);
  const today=chinaDate();
  const [all, showAll] = useState(false);
  const limited = !all && days.length > 10;
  const first = Math.max(0, Math.min(days.length - 7, days.findIndex(day => day.date === today)));
  return <Panel style={{gap:0,paddingVertical:4}}>
    {limited && <Button mode="plain" onPress={() => showAll(true)}>See all days</Button>}
    {days.map((day,i)=>{
      if (limited && (i < first || i >= first + 7)) return null;
      const stop=guide.stops[day.picks[0]!];
      const change=day.kind==='transfer'?transferMode(plan.id,day.base,day.end):undefined;
      const icon=change==='road'?'route':change==='flight'?'plane':symbols[day.kind];
      const title=dayLabel(guide,day,lang);
      return <Pressable key={day.date} accessibilityRole="button" onPress={()=>onDay(i)}
        accessibilityLabel={formatDayTitle(i,day.date,lang)+' · '+title}
        style={({pressed})=>[common.row,{paddingVertical:12,gap:12,borderTopWidth:i===0?0:1,borderTopColor:palette.separator},pressed&&{opacity:.64}]}>
        {stop?<StopArt stop={stop.key} style={{width:52,height:56,borderRadius:radius.image}}/>:
          <View style={{width:52,height:56,borderRadius:radius.image,backgroundColor:palette.tint,alignItems:'center',justifyContent:'center'}}>
            <Icon name={icon} size={24} color={palette.accent}/>
          </View>}
        <View style={{flex:1,gap:3}}>
          <T kind="label" raw style={{color:today===day.date?palette.success:palette.accent}}>
            {today===day.date?(zh?'今天 · ':'Today · '):''}{zh?'第 '+(i+1)+' 天':'Day '+(i+1)} · {formatDate(day.date,false,lang)}
          </T>
          <T raw kind="card">{title}</T>
        </View>
        <Icon name="chevron" size={16} color={palette.muted}/>
      </Pressable>;
    })}
  </Panel>;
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
  const at=plan.order.indexOf(active);
  const next=plan.order[at+1];
  const neighbor=next??plan.order[at-1];
  const distance=neighbor===undefined||focus.pointPending||stops[neighbor]!.pointPending?null:distanceText(separation(focus.location,stops[neighbor]!.location),zh);
  return <>
    <Panel style={{gap:12}}>
      <RegionalMap {...{plan,active,onPick}}/>
      <View style={common.row}>
        <StopArt stop={focus.key} style={{width:53,height:58,borderRadius:radius.image}}/>
        <View style={{flex:1,gap:3}}>
          <T raw kind="label">{formatDayTitle(dayIndex,day.date,lang)}</T>
          <T raw kind="card">{visitName(focus,lang)}</T>
        </View>
        <IconButton round name="chevron" label="Day details" onPress={()=>onDay(dayIndex)}/>
      </View>
      {distance&&<View style={[common.row,{gap:8}]}>
        <Icon name="route" size={16} color={palette.muted}/>
        <T kind="small" raw style={{flex:1}}>{zh
          ?(next===undefined?'距上一站直线约 ':'距下一站直线约 ')+distance
          :distance+' '+(next===undefined?'from the previous stop':'to the next stop')+' · straight line'}</T>
      </View>}
      <T raw style={{fontSize:15,lineHeight:21}}>{zh?focus.zh:focus.en}</T>
      {focus.pointPending&&<T raw kind="small">{zh?'地图仅标示大致区域，请用下方新馆地址导航。':'The map shows the area. Use the new building address below for directions.'}</T>}
      <T raw selectable kind="card">{focus.pin}</T>
      <View style={common.wrap}>
        <Button icon="navigate" onPress={()=>navigate(true)}>Directions</Button>
        <Button mode="plain" onPress={()=>onShow(focus.name,focus.pin)}>Show in Chinese</Button>
      </View>
    </Panel>
    <GroupedList>
      {plan.order.map((index,i)=><ListRow key={index} title={visitName(stops[index]!,lang)} subtitle={stops[index]!.pin}
        leading={<View style={{width:31,height:31,backgroundColor:active===index?palette.accentFill:palette.tint,borderRadius:16,alignItems:'center',justifyContent:'center'}}>
          <T kind="label" style={{color:active===index?palette.onPhoto:palette.accent}}>{i+1}</T>
        </View>} onPress={()=>onPick(index,true)}/>)}
    </GroupedList>
    <TravelNotes {...{plan,openUrl,onCopy}}/>
    {nav&&<StopNavigator {...{plan,index:active,openUrl}} from={prior===undefined?undefined:stops[prior]!.pin} onClose={()=>navigate(false)}/>}
  </>;
}

export function RegionalHotels({plan,done,toggle,firstStay,areas,addresses,onAddress,openUrl,onShow,onSettings}:Pick<ActionProps,'plan'|'addresses'|'openUrl'|'onShow'>&{
  done:string[];toggle:(key:string)=>void;firstStay?:string;areas?:Record<string,string>;onSettings:()=>void;onAddress?:(key:string,value:string)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {data,stops,region}=regionalGuide(plan.id);
  const days=regionalDays(plan),stays=regionalStays(days);
  const {rooms,nightly,currency,requiresQuote}=regionEstimate(plan,days);
  const today=chinaDate();
  const [date,choose]=useState(()=>firstStay??stays.find(s=>s.checkIn<=today&&s.checkOut>today)?.checkIn??
    stays.find(s=>s.checkOut>today&&!done.includes(bookingId(plan,s)))?.checkIn);
  const selected=stays.find(s=>s.checkIn===date)??stays[0];
  const [failedArea,setFailedArea]=useState<string>();
  async function showArea(date:string,city:string,area:string,custom?:string){
    if(custom&&!chineseReady()){
      try{await loadChinese()}catch{setFailedArea(date);return}
    }
    setFailedArea(undefined);
    onShow('I am looking for accommodation around here.',city+' · '+(custom?toChinese(custom):area));
  }
  const booked=stays.filter(s=>done.includes(bookingId(plan,s))).reduce((n,s)=>n+s.nights,0);
  const nightCount=days.length-1;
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
    {nightCount>0&&<View style={{gap:12}}>
      <View style={common.row}>
        <T raw kind="label" style={{flex:1,color:booked===nightCount?palette.success:palette.soft}}>
          {zh?'已确认 '+booked+' / '+nightCount+' 晚':booked+' of '+nightLabel(nightCount,false)+' confirmed'}
        </T>
        <T raw kind="small">{groupLabel(plan.people,zh)} · {rooms}{zh?' 间':rooms===1?' room':' rooms'}</T>
      </View>
      {stays.length>1&&<View style={[common.wrap,{gap:8}]}>
        {stays.map((s,i)=>{
          const name=baseName(data.bases[s.base]!,lang),active=s===selected,confirmed=done.includes(bookingId(plan,s));
          return <Pressable key={s.checkIn} accessibilityRole="button" aria-pressed={active} accessibilityState={{selected:active}}
            accessibilityLabel={name+' · '+tripRange(s.checkIn,s.checkOut,lang)+(confirmed?(zh?' · 已确认':' · Confirmed'):'')}
            onPress={()=>choose(s.checkIn)} style={({pressed})=>[common.row,{minHeight:44,maxWidth:'100%',gap:4,paddingHorizontal:12,
              paddingVertical:8,borderRadius:22,backgroundColor:active?palette.night:palette.paper},pressed&&{opacity:.74}]}>
            {confirmed?<Icon name="done" size={16} color={active?palette.onPhoto:palette.success}/>:<T raw kind="small" style={{color:active?palette.photoSoft:palette.muted}}>{i+1}</T>}
            <T raw kind="label" style={{flexShrink:1,color:active?palette.onPhoto:palette.ink}}>{name}</T>
          </Pressable>;
        })}
      </View>}
    </View>}
    {selected&&[selected].map(s=>{
      const base=data.bases[s.base]!;
      const focus=stops[plan.order.find(i=>stops[i]!.base===s.base)??plan.order[0]!]!;
      const key=addressKey(s),address=addresses?.[key]??'';
      const area=areas?.[s.checkIn],custom=area&&area!==base.area?area:undefined;
      const chinese=custom?toChinese(custom):base.areaZh;
      const link=stayUrl(base.en+', '+region.name,s.checkIn,s.checkOut,plan.people,rooms);
      const id=bookingId(plan,s),checked=done.includes(id);
      // Resolve Helper's choice back to a public area. A saved address or
      // unknown string must never become part of the outgoing search.
      const city=Object.values(cities).find(c=>c.chinese===base.zh);
      const district=custom?city?.hotels.find(h=>h.area===custom)?.area:base.area;
      const offer=district&&!requiresQuote&&!checked&&link?
        partners.hotel([...new Set([district,base.en,region.name])].join(', '),s.checkIn,s.checkOut,plan.people,rooms,city?.id):undefined;
      const total=s.nights*rooms;
      const heading=baseName(base,lang)+' · '+nightLabel(s.nights,zh);
      return <Panel key={s.checkIn} style={{gap:0,padding:0,overflow:'hidden'}}>
        <View style={{minHeight:150,padding:16,paddingTop:62,backgroundColor:palette.night,justifyContent:'flex-end',gap:3}}>
          <StopArt stop={focus.key}/>
          <PhotoShade strong id="overnightBase"/>
          <T kind="label" style={{color:palette.onPhoto}} raw>{heading}</T>
          <T kind="heading" style={{color:palette.onPhoto,fontSize:22,lineHeight:30}} raw>{custom?(zh?chinese:custom):areaName(base,lang)}</T>
        </View>
        <View style={{padding:16,gap:12}}>
          <View style={[common.row,{gap:8}]}>
            {[s.checkIn,s.checkOut].map((value,i)=><View key={value} style={{flex:1,gap:3,paddingLeft:i?12:0,
              borderLeftWidth:i?1:0,borderColor:palette.line}}>
              <T raw kind="small">{i?(zh?'退房':'Check-out'):(zh?'入住':'Check-in')}</T>
              <T raw kind="card" style={{fontSize:16}}>{tripRange(value,value,lang)}</T>
            </View>)}
          </View>
          <View style={common.rule}/>
          {!requiresQuote&&<View style={{gap:1}}>
            <T raw kind="card">{money(currency,[nightly[0]*total,nightly[1]*total],zh)}{zh?' 预估合计':' est. total'}</T>
            {total>1&&<T raw kind="small">{money(currency,nightly,zh)}{zh?' / 间夜':' / room per night'}</T>}
          </View>}
          {offer&&<T raw kind="small">{zh?'也可以直接向酒店预订。':'You can also book directly with the hotel.'}</T>}
          {!requiresQuote&&!checked&&offer?.provider!=='booking'&&(link?<Button style={{alignSelf:'stretch'}} icon="external" onPress={()=>openUrl(link)}>Search on Booking.com</Button>:
            <Button mode="soft" icon="calendar" onPress={onSettings}>Update travel dates</Button>)}
          {offer&&<PartnerButton link={offer} openUrl={openUrl}/>}
          <Pressable accessibilityRole="checkbox" accessibilityState={{checked}} aria-checked={checked}
            accessibilityLabel={(zh?'确认住宿 · ':'Confirm stay · ')+heading} onPress={()=>toggle(id)}
            style={({pressed})=>[common.row,{minHeight:44,gap:8},pressed&&{opacity:.7}]}>
            <View style={{width:24,height:24,borderRadius:10,borderWidth:1.5,alignItems:'center',justifyContent:'center',
              backgroundColor:checked?palette.successFill:palette.paper,borderColor:checked?palette.success:palette.control}}>
              {checked&&<Icon name="check" color={palette.onPhoto} size={17}/>}
            </View>
            <View style={{flex:1}}>
              <T raw kind="card" style={{fontSize:16,color:checked?palette.success:palette.ink}}>
                {checked?(zh?'已确认住宿':'Stay confirmed'):(zh?'我已确认住宿':'I’ve confirmed this stay')}
              </T>
              <T raw kind="small">{zh?'仅更新清单，无法在此下单。':'Checklist only. This won’t book a room.'}</T>
            </View>
          </Pressable>
          <View style={common.rule}/>
          {onAddress&&<StayCard key={key+address} value={address} save={v=>onAddress(key,v)}
            show={v=>onShow('Please take me to this hotel.','麻烦送我到这家酒店。\n'+v)}/>}
          <T raw kind="small">{arrival(plan.id,s.base,lang).ride}</T>
          {!address&&<Button mode="plain" icon="translate" onPress={()=>void showArea(s.checkIn,base.zh,base.areaZh,custom)}>Show area in Chinese</Button>}
          {!address&&failedArea===s.checkIn&&<T raw kind="small">{zh?'中文加载失败，请联网后重试。':'Couldn’t load Chinese. Reconnect and try again.'}</T>}
        </View>
      </Panel>;
    })}
    {!!stays.length&&<T raw kind="small">{onAddress?(Platform.OS==='ios'?(zh?'设备备份可包含酒店地址，分享、导出和旅伴同步不包含。':'Device backups can include hotel addresses. Sharing, exports and team sync exclude them.'):
      Platform.OS==='android'?(zh?'酒店地址可随行程备份，不随行程分享、导出或旅伴同步。':'Android may back up hotel addresses. Sharing, exports and team sync exclude them.'):
      zh?'酒店地址默认留在本机，分享和旅伴同步均不包含。':'Hotel addresses are local by default. Sharing, itinerary exports and team sync exclude them.'):
      (zh?'将路线保存到“行程”后，可以添加酒店地址并离线出示给司机。':'Save this trip to add private hotel addresses and show them to drivers offline.')}</T>}
    {!requiresQuote&&stays.length>0&&<T raw kind="small">{zh?'均为住宿片区和估算。外部搜索会带上城市、日期和成人房间数。下单前请确认实际片区、客人证件、入住时间、税费及退改规则。':
      'Prices are estimates. External searches include the destination, dates, adults and rooms. Confirm the neighbourhood, ID requirements, check-in, taxes and cancellation terms with the property.'}</T>}

  </>;
}

export function RegionalPrep({plan,onHelp,done,toggle,openUrl,stays,download,onDay}:Pick<ActionProps,'plan'|'openUrl'>&{
  onHelp:(topic:'visa'|'Payments'|'Connectivity'|'Transport')=>void;
  done:string[];toggle:(id:string)=>void;stays:(checkIn:string)=>void;download:()=>void;onDay:(i:number)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const tasks=regionalTasks(plan,lang),today=chinaDate();
  const days=regionalDays(plan);
  const past=days.at(-1)!.date<today;
  const first=tasks.find(task=>!done.includes(task.id));
  const [expanded,expand]=useState<string>();
  const selected=expanded??first?.id;
  return <Panel style={{gap:12}}>
    <View style={[common.row,{gap:12}]}>
      <ProgressDial size={54} count={done.length} total={tasks.length}/>
      <View style={{flex:1,gap:2}}>
        <T kind="heading">{past?'Past trip':first?'Before you go':'Ready to go'}</T>
        <T raw kind="small">{done.length} / {tasks.length} {zh?'已完成 · 建议核对日期':'done · Suggested check-in dates'}</T>
      </View>
    </View>
    <VisitNotices visits={regionalVisits(days,regionalGuide(plan.id).stops,zh)} openUrl={openUrl}/>
    {tasks.map(task=>{
      const checked=done.includes(task.id);
      const open=task.id===selected;
      return <View key={task.id} style={{gap:8,borderTopWidth:1,borderTopColor:palette.separator,paddingTop:12}}>
        <View style={[common.row,{gap:4}]}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{checked}} aria-checked={checked}
            accessibilityLabel={task.name} onPress={()=>{toggle(task.id);expand(undefined)}}
            style={{width:44,height:46,alignItems:'center',justifyContent:'center',marginLeft:-9}}>
            <View style={{width:24,height:24,borderRadius:16,borderWidth:1.5,alignItems:'center',justifyContent:'center',
              backgroundColor:checked?palette.successFill:palette.paper,borderColor:checked?palette.success:palette.control}}>
              {checked&&<Icon name="check" color={palette.onPhoto} size={17}/>}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} aria-expanded={open}
            style={[common.row,{flex:1,minHeight:49}]} onPress={()=>expand(open?'':task.id)}>
            <View style={{flex:1}}>
              <T raw kind="label" style={{color:checked?palette.success:!past&&task.due<=today?palette.warning:palette.accent}}>
                {checked?t('Done'):!past&&task.due<=today?t('Check now'):formatDate(task.due,false,lang)}
              </T>
              <T raw kind="card" style={{fontSize:16,lineHeight:22,color:checked?palette.muted:palette.ink}}>{task.name}</T>
            </View>
            <Icon name={open?'up':'down'} color={palette.muted} size={17}/>
          </Pressable>
        </View>
        {open&&<View style={{paddingLeft:40,gap:4}}>
          <T raw style={{fontSize:15,lineHeight:22}}>{task.detail}</T>
          {!!task.url&&<Button mode="plain" style={{alignSelf:'flex-start'}} icon="external" onPress={()=>openUrl(task.url!)}>{task.label??'Local guide'}</Button>}
          {task.id.startsWith('entry-')&&<><GovernmentNote/><Button mode="soft" icon="globe" onPress={()=>onHelp('visa')}>Visa & transit</Button></>}
          {task.id.startsWith('connect-')&&!['mo','hk','tw'].includes(plan.id)&&<View style={common.wrap}>
            <Button mode="soft" icon="wallet" onPress={()=>onHelp('Payments')}>Payments</Button>
            <Button mode="soft" icon="globe" onPress={()=>onHelp('Connectivity')}>Mobile data</Button>
          </View>}
          {task.id.startsWith('rides-')&&!['mo','hk','tw','xz'].includes(plan.id)&&<Button mode="soft" icon="train" onPress={()=>onHelp('Transport')}>Transport tips</Button>}
          {task.checkIn&&<Button mode="soft" icon="bed" onPress={()=>stays(task.checkIn!)}>View stays</Button>}
          {task.pick!==undefined&&<Button mode="soft" icon="ticket" onPress={()=>onDay(regionalDays(plan).findIndex(d=>d.picks.includes(task.pick!)))}>Visit details</Button>}
          {task.id.startsWith('offline-')&&<Button mode="soft" icon="download" onPress={download}>Download route</Button>}
        </View>}
      </View>;
    })}
    <T raw kind="small">{zh?(Platform.OS==='android'?'日期为建议检查时间，实际放票以官方为准。勾选进度可随行程备份。':'日期为建议检查时间，实际放票以官方为准。勾选进度可随行程备份。'):
       'These are reminders. Check ticket releases with the venue. Save to Trips to keep your progress on this device.'}</T>
  </Panel>;
}
