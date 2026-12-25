import {useEffect,useMemo,useState} from 'react';
import {Platform,AppState,Pressable,View} from 'react-native';
import {setStringAsync} from 'expo-clipboard';
import {bookingAgenda,bookingLabel,maxBookings,type Booking,type BookingContext,type BookingRow} from './bookings';
import {Navigate} from './Navigate';
import {BookingPass,BookingListItem} from './BookingPass';
import {BookingEditor} from './BookingEditor';
import {bookingStyle} from './BookingArt';
import {useLanguage} from './language';
import {formatDate} from './planner';
import {Button,common,depth,Icon,palette,Panel,Sheet,T} from './ui';

function useAgenda(context:BookingContext){
  const [time,tick]=useState(Date.now);
  useEffect(()=>{
    if(!context.items.length)return;
    const sync=()=>tick(Date.now());
    sync();
    const timer=setInterval(sync,30000);
    const active=AppState.addEventListener('change',s=>{if(s==='active')sync()});
    return ()=>{clearInterval(timer);active.remove()};
  },[context.items]);
  return useMemo(()=>bookingAgenda(context.items,context.days,time),[context.items,context.days,time]);
}

export function ReservationLink({context,onPress,date,subtle=false}:{
  context:BookingContext;onPress:()=>void;date?:string;subtle?:boolean;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {next,needsReview,rows,clashes}=useAgenda(context);
  const inDay=rows.filter(r=>r.item.date===date&&!r.review);
  const pick=date?inDay.find(r=>!r.item.done&&!r.past)??inDay[0]:next;
  const b=pick?.item;
  const number=date?inDay.length:rows.length;
  const message=!date&&needsReview.length?(zh?'待核对 · ':'To review · ')+needsReview.length:
    (date?inDay.some(r=>r.conflicts.length):clashes.length)?(zh?'时间重叠':'Overlapping times'):'';
  const label=zh?'预订时间表':'Reservations';
  if(!number&&subtle)return <Button mode="plain" icon="ticket" onPress={onPress}>{zh?'记下预订':'Add reservation'}</Button>;
  const hint=b?(date?'':formatDate(b.date,false,lang)+' · ')+b.time+'  '+b.title:
    number?(zh?'查看已存的时间':'View saved times'):(zh?'记录车次、航班和门票时间':'Save train, flight & entry times');
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
    style={({pressed})=>[common.row,depth.card,{paddingHorizontal:16,paddingVertical:12,gap:12,
      borderRadius:22,backgroundColor:pressed?palette.tint:palette.paper}]}
    onPress={onPress}>
    <View style={{width:41,height:41,borderRadius:16,backgroundColor:b?bookingStyle[b.kind].ink:palette.night,justifyContent:'center',alignItems:'center'}}>
      <Icon name={b?bookingStyle[b.kind].icon:'ticket'} color={palette.onPhoto} size={21}/>
    </View>
    <View style={{flex:1,gap:2}}>
      <T raw kind={b?'label':'card'} style={!b?{fontSize:16,lineHeight:21}:undefined}>
        {pick?.current?(zh?'正在进行':'In progress'):label}{number?' · '+number:''}
      </T>
      <T raw numberOfLines={2} kind={b?'card':'small'} style={b?{fontSize:16,lineHeight:21}:undefined}>{hint}</T>
      {!!message&&<T raw kind="small" style={{color:palette.warning}}>{message}</T>}
    </View>
    <Icon name={number?'chevron':'plus'} size={18}/>
  </Pressable>;
}

type Screen={mode:'list'}|{mode:'edit'|'view'|'show'|'map'|'remove';id?:string};
export function BookingWallet({context,date,ticket,onClose}:{
  context:BookingContext;date?:string;ticket?:'train'|'flight';onClose:()=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {rows,upcoming,previous,needsReview,next,clashes}=useAgenda(context);
  const [direct,matchTicket]=useState(()=>ticket?upcoming.find(r=>r.item.kind===ticket)?.item.id??null:undefined);
  const [screen,change]=useState<Screen>(()=>direct?{mode:'view',id:direct}:date&&rows.length<maxBookings&&!rows.some(r=>r.item.date===date)?{mode:'edit'}:{mode:'list'});
  const [message,notice]=useState('');
  const [history,reveal]=useState(false);
  const id=screen.mode==='list'?undefined:screen.id;
  const row=rows.find(r=>r.item.id===id);
  const item=row?.item;
  const list=()=>{matchTicket(undefined);notice('');change({mode:'list'})};
  const view=(key:string)=>{notice('');change({mode:'view',id:key})};
  const back=()=>item?view(item.id):list();
  const title=zh?'预订时间表':'Reservations';
  const zone=zh?'中国时间 · UTC+8':'China time · UTC+8';
  const status=message&&<View accessibilityLiveRegion="polite"><T raw kind="small">{message}</T></View>;
  const commit=(toSave?:Booking)=>{
    const values=context.items.filter(b=>b.id!==id);
    if(toSave)values.push(toSave);
    if(values.length>maxBookings||!context.commit(values)){notice(zh?'未能保存，请检查本机存储。':'Could not save. Check device storage.');return false;}
    list();
    if(toSave?.done)reveal(true);
    return true;
  };
  if(direct===null&&ticket){
    const review=needsReview.some(r=>r.item.kind===ticket);
    return <Sheet title={ticket==='train'?(zh?'我的火车':'My train'):(zh?'我的航班':'My flight')} detail={zone} onClose={onClose} compact>
      <T raw>{review?(zh?'请对照订单核对日期和地点。':'Check the date and place against your reservation.'):
        ticket==='train'?(zh?'这趟行程暂无后续车次。':'No upcoming train saved for this trip.'):
        (zh?'这趟行程暂无后续航班。':'No upcoming flight saved for this trip.')}</T>
      <Button icon="ticket" onPress={list}>{zh?'全部预订':'All reservations'}</Button>
    </Sheet>;
  }
  if(screen.mode==='edit')return <BookingEditor context={context} initial={item} date={date} close={back} onSave={commit}/>;
  if(screen.mode==='map'&&item?.address&&!row?.review)return <Navigate address={item.address} onClose={back} privateAddress/>;
  if(screen.mode==='show'&&item?.address)return <Sheet fullScreen title={zh?'出示地点':'Show place'} onClose={back}>
    <T raw kind="label">{formatDate(item.date,true,lang)} · {bookingLabel(item,zh)}</T>
    <T raw kind="heading">{item.title}</T>
    <T raw selectable style={{fontWeight:'600',fontSize:34,lineHeight:50,paddingVertical:24}}>{item.address}</T>
    <Button mode="soft" icon="copy" onPress={()=>{
      setStringAsync(item.address!).then(ok=>notice(ok?(zh?'地址已复制':'Address copied'):(zh?'请长按地址复制。':'Select the address to copy it.')))
        .catch(()=>notice(zh?'请长按地址复制。':'Select the address to copy it.'));
    }}>{zh?'复制地点':'Copy place'}</Button>
    {status}
  </Sheet>;
  if(screen.mode==='remove'&&item)return <Sheet title={zh?'移除这条记录？':'Remove reservation?'} onClose={back} compact>
    <T raw kind="card">{item.title}</T>
    <T raw>{zh?'仅移除本机的时间记录。已购买的门票或订单不会被取消。':'This removes the note from this device. Your booking with the provider stays in place.'}</T>
    {status}
    <Button icon="trash" onPress={()=>commit()}>{zh?'从本机移除':'Remove from device'}</Button>
    <Button mode="plain" onPress={back}>Cancel</Button>
  </Sheet>;
  if(screen.mode==='view'&&row&&item)return <Sheet title={zh?'预订详情':'Reservation details'} onClose={direct&&item.id===direct?onClose:list} detail={zone} compact>
    <BookingPass row={row}/>
    {row.review&&<T raw style={{color:palette.warning}}>{zh?'当天安排有变动。请核对预订后编辑保存。':'Your plan changed. Check your confirmation, then edit and save this time.'}</T>}
    {!!row.conflicts.length&&<T raw style={{color:palette.warning}}>{zh?'时间重叠 · ':'Overlaps with '}{rows.filter(r=>row.conflicts.includes(r.item.id)).map(r=>r.item.title).join(' · ')}</T>}
    {item.address&&<Panel style={{gap:8}}>
      <T raw selectable kind="card">{item.address}</T>
      <View style={[common.wrap,{gap:8}]}>
        {!row.review&&<Button icon="navigate" style={{flex:1,minWidth:115,paddingHorizontal:8}} onPress={()=>change({mode:'map',id:item.id})}>Navigate</Button>}
        <Button icon="expand" style={{flex:1,minWidth:118,paddingHorizontal:8}} mode="soft" onPress={()=>change({mode:'show',id:item.id})}>{zh?'出示地点':'Show place'}</Button>
      </View>
    </Panel>}
    {status}
    <Button mode={row.review?'primary':'soft'} onPress={()=>change({mode:'edit',id:item.id})}>{zh?'编辑时间':'Edit reservation'}</Button>
    {!row.review&&<Button mode="plain" icon={item.done?'reset':'check'} onPress={()=>commit({...item,done:item.done?undefined:true})}>
      {item.done?(zh?'恢复待办':'Mark as open'):(zh?'标记完成':'Mark as done')}
    </Button>}
    <Button mode="plain" icon="trash" onPress={()=>change({mode:'remove',id:item.id})}>{zh?'移除记录':'Remove reservation'}</Button>
    <Button mode="plain" icon="back" onPress={list}>{zh?'全部预订':'All reservations'}</Button>
  </Sheet>;
  const selected=date?rows.filter(r=>r.item.date===date&&!r.review):[];
  const lead=selected.find(r=>!r.past&&!r.item.done)??selected[0]??next;
  const regular=upcoming.filter(r=>r!==lead&&!selected.includes(r));
  const past=previous.filter(r=>!selected.includes(r));
  function render(r:BookingRow){return <BookingListItem key={r.item.id} row={r} onPress={()=>view(r.item.id)}/>}
  return <Sheet title={title} detail={zone} onClose={onClose} compact>
    {!!lead&&<>
      <T raw kind="label">{selected.length?formatDate(lead.item.date,true,lang):lead.current?(zh?'正在进行':'In progress'):(zh?'接下来':'Up next')}</T>
      <BookingPass row={lead} onPress={()=>view(lead.item.id)}/>
      {selected.filter(r=>r!==lead).map(render)}
    </>}
    {!rows.length&&<BookingPass/>}
    {!!clashes.length&&<T raw kind="small" style={{color:palette.warning}}>
      {zh?'有重叠时间，点开记录查看。':'Some times overlap. Open a reservation to check.'}
    </T>}
    {rows.length<maxBookings?<Button icon="plus" style={{alignSelf:'stretch',minHeight:49}} onPress={()=>change({mode:'edit'})}>{zh?'记下预订':'Add reservation'}</Button>:
      <T raw>{zh?'预订记录已满，请先移除旧记录。':'Remove an old reservation to make room.'}</T>}
    {!!needsReview.length&&<View style={{gap:8}}>
      <T raw kind="card" style={{color:palette.warning}}>{zh?'需要核对':'Needs review'}</T>
      <T raw kind="small">{zh?'行程有变，原预订时间保持不变。':'Your itinerary changed. These reservations still have their original dates.'}</T>
      {needsReview.map(render)}
    </View>}
    {!!regular.length&&<View style={{gap:8}}>
      <T raw kind="card">{zh?'其他安排':'Upcoming'}</T>
      {regular.map(render)}
    </View>}
    {!!past.length&&<View style={{gap:8}}>
      {!!(lead||needsReview.length)&&<Button mode="plain" icon={history?'up':'down'} onPress={()=>reveal(!history)}>{(zh?'以往及已完成 · ':'Past & done · ')+past.length}</Button>}
      {(history||!lead&&!needsReview.length)&&past.map(render)}
    </View>}
    <View style={[common.row,{alignItems:'flex-start',gap:8}]}>
      <Icon name="lock" size={15} color={palette.muted}/>
      <T raw kind="small" style={{flex:1}}>
        {Platform.OS==='ios'?(zh?'设备备份可包含这些备注，分享和旅伴同步不包含。请保留商家的正式凭证。':'Device backups can include these notes. Sharing and team sync exclude them. Keep your original ticket or confirmation.'):
        Platform.OS==='android'?(zh?'可随行程备份，不随旅伴同步或分享。请保留商家的正式凭证。':'Android may back up these notes. Sharing and team sync exclude them. Keep your original ticket or confirmation.'):
          zh?'默认保存在本机，不随旅伴同步或分享。请保留商家的正式凭证。':'Local by default. Excluded from sharing and team sync. Keep your original ticket or confirmation.'}
      </T>
    </View>
  </Sheet>;
}
