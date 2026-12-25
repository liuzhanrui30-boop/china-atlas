import {Pressable,View,useWindowDimensions} from 'react-native';
import {BookingArt,bookingStyle} from './BookingArt';
import {bookingLabel,type BookingRow} from './bookings';
import {formatDate} from './planner';
import {useLanguage} from './language';
import {common,Icon,palette,T} from './ui';

export function BookingPass({row,onPress}:{row?:BookingRow;onPress?:()=>void}){
  const lang=useLanguage(),zh=lang==='zh';
  const {width,fontScale}=useWindowDimensions();
  const small=width/fontScale<365;
  const b=row?.item;
  const kind=b?.kind??'train';
  const {icon}=bookingStyle[kind];
  const label=b?bookingStyle[kind][lang]+'  ·  '+formatDate(b.date,false,lang):(zh?'离线可查':'Available offline');
  const when=b?bookingLabel(b,zh):(zh?'暂无预订':'No reservations yet');
  const title=b?.title??(zh?'记下车次、航班或门票时间。':'Add a train, flight or ticket time.');
  const card=<View style={{minHeight:165,padding:20,gap:12,justifyContent:'space-between',borderRadius:22,overflow:'hidden',backgroundColor:bookingStyle[kind].ink}}>
    <BookingArt kind={kind}/>
    <View style={[common.row,{gap:8,alignSelf:'flex-start',maxWidth:'88%'}]}>
      <Icon name={icon} color={palette.onPhoto} size={17}/>
      <T raw kind="label" style={{color:palette.onPhoto,flexShrink:1,fontSize:15}}>{label}</T>
    </View>
    <View style={{gap:4,maxWidth:b?'75%':'70%'}}>
      <T raw kind="heading" style={{color:palette.onPhoto,letterSpacing:-.9,fontSize:b?.end?small?20:22:small?28:28,
        lineHeight:b?.end?29:36,fontVariant:['tabular-nums']}}>{when}</T>
      <T raw numberOfLines={onPress?2:undefined} style={{fontWeight:b?'600':'500',fontSize:b?17:15,lineHeight:b?22:20,color:palette.onPhoto,maxWidth:b?small?145:214:178}}>{title}</T>
    </View>
  </View>;
  if(!onPress)return card;
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={[label,when,title].join(', ')}
    style={({pressed})=>pressed&&{opacity:.84}}>{card}</Pressable>;
}

export function BookingListItem({row,onPress}:{row:BookingRow;onPress:()=>void}){
  const lang=useLanguage(),zh=lang==='zh',b=row.item;
  const {ink,icon}=bookingStyle[b.kind];
  const note=row.review?(zh?'安排已变更':'Check date & place'):row.conflicts.length?(zh?'时间重叠':'Overlap'):b.done?(zh?'已完成':'Done'):'';
  return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[common.row,{
    backgroundColor:pressed?palette.pale:palette.paper,padding:12,borderRadius:16,gap:12,minHeight:68}]}>
    <View style={{width:40,height:40,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:ink+'12'}}>
      <Icon name={b.done?'done':icon} size={20} color={ink}/>
    </View>
    <View style={{flex:1,gap:3}}>
      <T raw kind="label" style={{color:ink}}>{formatDate(b.date,false,lang)} · {bookingLabel(b,zh)}</T>
      <T raw kind="card" style={{fontSize:16,lineHeight:21}}>{b.title}</T>
      {!!note&&<T raw kind="small" style={{color:b.done?palette.muted:palette.warning}}>{note}</T>}
    </View>
    <Icon name="chevron" size={16} color={palette.muted}/>
  </Pressable>;
}
