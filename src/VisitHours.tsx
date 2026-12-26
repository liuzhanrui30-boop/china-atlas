import {durationText} from './durationText';
import {fullyClosed} from './notices';
import {View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {useLanguage} from './language';
import {formatDate,nextDate,openOn} from './planner';
import type {Place} from './catalog';
import {useChinaClock} from './DayCompass';
import {chinaClock} from './today';
import {guideHours,visitStatus,visitWarning} from './visitFit';
import {TravelDates} from './TravelDates';
import {Button,common,Icon,Panel,T,palette} from './ui';

type Range=NonNullable<ReturnType<typeof guideHours>>;
const x=(m:number)=>m/5;
const hours=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const short=(m:number)=>String(Math.floor(m/60)).padStart(2,'0');
function HoursStrip({range,now}:{range:Range;now?:number}){
  const zh=useLanguage()==='zh';
  const times=[0,360,720,1080,1440];
  const a=x(range.open),b=x(range.close);
  return <View accessible accessibilityLabel={(zh?'攻略时段 ':'Guide hours ')+range.label} style={{gap:3}}>
    <Svg viewBox="0 0 288 35" width="100%" height={35} preserveAspectRatio="none" aria-hidden>
      <Defs>
        <LinearGradient id="hours-sky" x1="0" x2="1" y1="0" y2="0">
          <Stop offset="0" stopColor="#C3D5F0"/>
          <Stop offset="0.3" stopColor="#F9E1BE"/>
          <Stop offset="0.54" stopColor="#CBE8FE"/>
          <Stop offset="0.73" stopColor="#F8DEBE"/>
          <Stop offset="1" stopColor="#BDCEF3"/>
        </LinearGradient>
        <LinearGradient id="hours-open" x1="0" x2="1" y1="0" y2="0">
          <Stop offset="0" stopColor="#0087E7"/>
          <Stop offset="1" stopColor="#195DDD"/>
        </LinearGradient>
      </Defs>
      <Rect y={6} width={288} height={22} rx={11} fill="url(#hours-sky)"/>
      <Rect x={a} y={6} width={b-a} height={22} rx={11} fill="url(#hours-open)"/>
      {Array.from({length:23},(_,i)=>{
        const z=(i+1)*12;
        return <Path key={z} d={'M'+z+' 25v-'+(i%3===2?10:4)} stroke={a<z&&z<b?palette.onPhoto:palette.deep} strokeOpacity=".6"/>;
      })}
      {now!==undefined&&<>
        <Path d={'M'+x(now)+' 3v29'} stroke={palette.ink} strokeWidth={2} strokeLinecap="round"/>
        <Circle cx={x(now)} cy={5} r={4} fill={palette.ink} stroke={palette.paper} strokeWidth={1.5}/>
      </>}
    </Svg>
    <View style={[common.row,{justifyContent:'space-between'}]}>
      {times.map(m=><T key={m} raw kind="small" style={{fontVariant:['tabular-nums']}}>{short(m)}</T>)}
    </View>
  </View>;
}

export function VisitHours({place,date,onChange}:{place:Place;date:string;onChange:(date:string)=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const instant=useChinaClock(),clock=chinaClock(instant),today=date===clock.date;
  const now=today?Number(clock.time.slice(0,2))*60+Number(clock.time.slice(3)):undefined;
  const range=guideHours(place,date);
  const status=visitStatus(place,date,instant),closed=status==='closed',warn=visitWarning(status);
  const alternative=warn&&Array.from({length:7},(_,i)=>nextDate(date,i+1)).find(d=>openOn(place,d));
  if(fullyClosed(place.id,date))return <Panel><TravelDates type="visit" start={date} onChange={onChange}/></Panel>;
  return <Panel style={{gap:12}}>
    <TravelDates type="visit" start={date} onChange={onChange}/>
    {warn&&<View accessibilityRole="alert" style={{gap:8,backgroundColor:palette.warningPale,borderRadius:16,padding:12}}>
      <View style={common.row}>
        <Icon name="alert" color={palette.warning}/>
        <T raw kind="card" style={{flex:1,color:palette.warning}}>{closed?t('Check for a closure','可能闭馆或不在开放季'):
          status==='ended'?t('Entry has ended','已过入场时间'):t('It may be too late today','今天可能来不及了')}</T>
      </View>
      <T raw>{closed?t('This date conflicts with the usual opening days or season.','这个日期与通常开放日或开放季不符。'):
        t('Allow '+durationText(place.minutes,false)+' to visit. Check last entry and today’s closing time.','游览约需 '+durationText(place.minutes,true)+'，请留意今天的最晚入场和闭馆时间。')}</T>
      {!!alternative&&<Button mode="outline" icon="calendar" onPress={()=>onChange(alternative)}>{t('Check ','查看 ')+formatDate(alternative,true,lang)}</Button>}
    </View>}
    {!closed&&range&&<>
      <View style={[common.wrap,{justifyContent:'space-between'}]}>
        <T raw kind="card" style={{color:palette.info}}>{range.label}</T>
        <T raw kind="small">{today?t('Local time ','当地时间 ')+clock.time:t('Guide hours','攻略时段')}</T>
      </View>
      <HoursStrip range={range} now={now}/>
      {range.entry!==undefined&&<T raw kind="label">{(place.id==='tp-palace'||place.id==='dujiangyan'?t('Last tickets · ','停止售票 · '):t('Last entry · ','最晚入场 · '))+hours(range.entry)}</T>}
    </>}
    <T>{place.hours??'Check with the venue'}</T>
    {!!place.bestTime&&<T kind="small">Best time to visit · {place.bestTime}</T>}
    <T raw kind="small">{t('Guide estimates only. Check holiday changes and timed entry with the venue.','以上为攻略参考，请向场馆确认节假日调整和分时入场要求。')}</T>
  </Panel>;
}
