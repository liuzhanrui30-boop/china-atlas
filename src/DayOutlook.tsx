import {openLink} from './externalLink';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {AppState,Pressable,StyleSheet,View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {displayPeriods,fetchWeather,wetWindow,temperature,type WeatherReport} from './forecast';
import {weatherURL} from './endpoints';
import type {ForecastId} from './forecastPoints';
import {formatDate,nextDate} from './planner';
import {useChinaDate} from './useChinaDate';
import {useLanguage} from './language';
import {Button,common,depth,Icon,palette,T} from './ui';

const source='https://api.met.no/weatherapi/locationforecast/2.0/documentation';
const license='https://creativecommons.org/licenses/by/4.0/';
const open=(url:string)=>void openLink(url).catch(()=>{});

function Sky({wet}:{wet:boolean}){
  const id='outlook'+useId().replace(/[^a-zA-Z0-9]/g,'');
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 340 149">
      <Defs><LinearGradient id={id} x1="0%" x2="90%" y1="85%" y2="8%">
        <Stop offset="0%" stopColor={wet?'#142D52':'#06376D'}/>
        <Stop offset="65%" stopColor={wet?'#315273':'#165D9C'}/>
        <Stop offset="100%" stopColor={wet?'#6E92AD':'#529BCA'}/>
      </LinearGradient></Defs>
      <Rect width={340} height={149} fill={'url(#'+id+')'}/>
      <Path d="M96 153L220 94L239 96L306 62L340 81V154Z" fill="#BCD6EB" opacity=".17"/>
      <Path d="M102 152L221 115L253 128L340 82V153Z" fill="#032C54" opacity=".3"/>
      <Path d="M210 152L283 126L296 130L340 99V152Z" fill="#052342" opacity=".24"/>
    </Svg>
    <Svg width={100} height={95} viewBox="0 0 110 100" style={{position:'absolute',right:10,top:7}}>
      {wet?<Path d="M49 49A24 24 0 1 1 83 15A25 25 0 0 0 95 51Z" fill="#B7D3EB" opacity=".34"/>:
        <><Circle cx={69} cy={36} r={30} fill="#FFF5D1" opacity=".18"/><Circle cx={69} cy={36} r={21} fill="#FFDA82"/></>}
      <Path d="M24 72C2 72 3 41 23 40C32 13 67 18 70 42C91 41 93 72 72 72Z" fill="#ECF8FF" opacity=".91"/>
      <Path d="M15 69Q18 50 37 50Q57 34 69 51Q87 50 82 67Q79 72 70 72H24Q17 72 15 69" fill="#fff" opacity=".64"/>
      {wet&&<Path d="M28 81L23 89M47 81L39 94M65 81L60 89" stroke="#BEE8FF" strokeWidth={4.1} strokeLinecap="round"/>}
    </Svg>
  </View>;
}

function OutlookCard({report,place}:{report:WeatherReport;place:string}){
  const lang=useLanguage(),zh=lang==='zh';
  const [fahrenheit,units]=useState(false);
  const {day,checked,stale}=report;
  const a=temperature(day.low,fahrenheit),b=temperature(day.high,fahrenheit);
  const checkedAt=new Date(checked+8*3600000).toISOString().slice(5,16).replace('T',' ');
  const periods=displayPeriods(day);
  const high=Math.max(1,...periods.map(p=>p.mm));
  return <View style={[depth.card,{borderRadius:22,overflow:'hidden',backgroundColor:palette.paper}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={zh?(fahrenheit?'切换至摄氏度':'切换至华氏度'):(fahrenheit?'Use Celsius':'Use Fahrenheit')}
      accessibilityHint={place+' · '+a+'–'+b+(fahrenheit?'°F':'°C')+' · '+day.mm+' mm'} onPress={()=>units(!fahrenheit)}
      style={({pressed})=>[{gap:8,padding:16,backgroundColor:palette.night},pressed&&{opacity:.9}]}>
      <Sky wet={day.mm>0}/>
      <View style={{paddingRight:80,gap:8}}>
        <T raw kind="label" style={{fontSize:15,lineHeight:20,color:palette.onPhoto}}>{place} · {formatDate(day.date,false,lang)}</T>
        <T raw kind="heading" style={{fontSize:28,lineHeight:36,fontWeight:'600',color:palette.onPhoto,letterSpacing:-.9}}>
          {a===b?String(a):a+' – '+b}{fahrenheit?'°F':'°C'}
        </T>
      </View>
      <View style={{...common.wrap,gap:8}}>
        <T raw style={{fontSize:15,lineHeight:21,fontWeight:'500',color:palette.onPhoto}}>{zh?'预计降水 ':'Precipitation '}{day.mm} mm</T>
        <T raw style={{fontSize:15,lineHeight:21,color:palette.onPhoto}}>· {day.from}:00–{day.to}:00</T>
      </View>
      <View style={[common.row,{gap:4}]}><Icon name="switch" size={15} color={palette.onPhoto}/>
        <T raw kind="small" style={{color:palette.photoSoft}}>{fahrenheit?'°C':'°F'}</T>
      </View>
    </Pressable>
    <View style={{paddingHorizontal:16,paddingTop:12,paddingBottom:8,gap:8}}>
      {periods.length>1&&periods.length<=4&&periods.map(period=><View key={period.from} style={[common.row,{gap:12}]}>
        <T raw kind="small" style={{minWidth:66}}>{period.from}:00–{period.to}:00</T>
        <View style={{height:6,borderRadius:999,backgroundColor:palette.pale,flex:1}}>
          <View style={{width:(100*period.mm/high)+'%' as `${number}%`,backgroundColor:palette.accentFill,height:6,borderRadius:999}}/>
        </View>
        <T raw kind="label" style={{minWidth:49,color:palette.soft,textAlign:'right'}}>{period.mm} mm</T>
      </View>)}
      <T raw kind="small" style={stale?{color:palette.warning}:undefined}>
        {stale?(zh?'较早的预报 · ':'Earlier forecast · '):''}{zh?'采样时段 · 中国时间 · 核对于 ':'Sampled hours · China time · checked '}{checkedAt}
      </T>
      <View style={[common.wrap,{gap:8}]}>
        <Pressable accessibilityRole="link" onPress={()=>open(source)} style={{minHeight:44,justifyContent:'center'}}>
          <T raw kind="label">{zh?'挪威气象研究所数据汇总':'Adapted from MET Norway'}</T>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={()=>open(license)} style={{minHeight:44,justifyContent:'center',paddingLeft:8}}>
          <T raw kind="label">CC BY 4.0</T>
        </Pressable>
      </View>
    </View>
  </View>;
}

export function DayOutlook({id,date,place,backup,point=false}:{
  id:ForecastId;date:string;place:string;backup?:(wet:boolean)=>ReactNode;point?:boolean;
}){
  const today=useChinaDate();
  const zh=useLanguage()==='zh';
  const [report,set]=useState<WeatherReport>(),[busy,wait]=useState(false);
  const [now,tick]=useState(()=>Date.now());
  const [failed,fail]=useState(false),[manual,toggle]=useState(false);
  const pending=useRef<AbortController|undefined>(undefined);
  useEffect(()=>{
    set(undefined);toggle(false);fail(false);wait(false);
    return ()=>{pending.current?.abort();pending.current=undefined};
  },[date,id]);
  useEffect(()=>{
    if(!report)return;
    const refresh=()=>{tick(Date.now());if(!report.stale&&Date.now()-report.checked>21600000)set({...report,stale:true})};
    const subscription=AppState.addEventListener('change',s=>{if(s==='active')refresh()});
    const timer=setInterval(refresh,60000);
    return ()=>{clearInterval(timer);subscription.remove()};
  },[report]);
  if(date<today)return null;
  const supported=date<=nextDate(today,9);
  const wet=wetWindow(report,now);
  async function check(){
    if(pending.current)return;
    wait(true);fail(false);
    const ctl=new AbortController();
    pending.current=ctl;
    const timer=setTimeout(()=>ctl.abort(),11500);
    try{
      const result=await fetchWeather(id,date,weatherURL,ctl.signal);
      if(pending.current!==ctl)return;
      tick(Date.now());set(result);fail(!result);
    }finally{
      clearTimeout(timer);
      if(pending.current===ctl){pending.current=undefined;wait(false)}
    }
  }
  if(!supported&&!backup)return null;
  return <View style={{gap:8}}>
    <View style={[common.wrap,{gap:8}]}>
      {supported&&<Button mode="soft" icon="weather" disabled={busy} onPress={check}>
        {busy?(zh?'查询中…':'Checking…'):report?(zh?'更新天气':'Refresh weather'):zh?'查看天气':'Check weather'}
      </Button>}
      {backup&&!wet&&<Button mode="plain" icon="landmark" onPress={()=>toggle(!manual)}>
        {manual?(zh?'收起备选':'Hide alternative'):(zh?'雨天备选':'Indoor alternative')}
      </Button>}
    </View>
    {failed&&<T raw kind="small">{zh?'暂无当日白天预报，原计划保持不变。':'No daytime forecast for this date. Your plan is unchanged.'}</T>}
    {report&&<OutlookCard report={report} place={place}/>}
    {report&&point&&<T raw kind="small">{zh?'景区附近的参考点。山区和不同海拔可能差异很大。':'Near this stop. Conditions can vary across mountains and elevations.'}</T>}
    {backup&&(manual||wet)&&backup(wet)}
  </View>;
}
