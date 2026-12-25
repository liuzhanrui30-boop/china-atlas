import {useMemo,useState} from 'react';
import {Keyboard,Pressable,TextInput,View} from 'react-native';
import {Button,common,Icon,IconButton,ListRow,palette,SegmentedControl,Sheet,T} from './ui';
import {DayOutlook} from './DayOutlook';
import {useLanguage} from './language';
import {useChinaDate} from './useChinaDate';
import {formatDate,nextDate} from './planner';
import {exactWeatherPlace,findWeatherPlaces,type WeatherPlace} from './weatherPlaces';

export function WeatherFinder({onClose,seed='',tomorrow=false}:{
  onClose:()=>void;seed?:string;tomorrow?:boolean;
}){
  const lang=useLanguage(),zh=lang==='zh',today=useChinaDate();
  const [query,search]=useState(seed);
  const [place,select]=useState<WeatherPlace|undefined>(()=>exactWeatherPlace(seed));
  const [limit,show]=useState(15);
  const [offset,pick]=useState(tomorrow?1:0);
  const when=nextDate(today,offset);
  const options=[zh?'今天':'Today',zh?'明天':'Tomorrow',zh?'后天':'In 2 days'];
  const matches=useMemo(()=>findWeatherPlaces(query),[query]);
  const area=(p:WeatherPlace)=>p.area?p.area[lang]:(zh?'市中心参考点':'City centre');
  const title=zh?'查天气':'Weather';
  if(place)return <Sheet compact title={title} detail={zh?'中国时间 · UTC+8':'China time · UTC+8'} onClose={onClose}>
    <View style={{borderRadius:22,backgroundColor:palette.paper,overflow:'hidden'}}>
      <ListRow icon="pin" title={place[lang]} subtitle={area(place)} onPress={()=>select(undefined)}/>
    </View>
    <SegmentedControl options={options} value={options[offset]!} onChange={key=>pick(options.indexOf(key))}/>
    <T raw kind="card">{formatDate(when,true,lang)}</T>
    <DayOutlook key={place.id+when} id={place.id} point={!!place.area} date={when} place={place[lang]}/>
    <T raw kind="small">{zh?'点击查询时只发送所选地点的标识。按白天有数据的时段汇总，实际天气随海拔与位置而变。':
      'A check sends the selected place ID. The summary covers available daytime hours. Elevation and local conditions can vary.'}</T>
    <Button mode="plain" icon="search" onPress={()=>select(undefined)}>{zh?'换一个地点':'Change place'}</Button>
  </Sheet>;
  const edit=(s:string)=>{search(s);show(15)};
  return <Sheet compact expanded title={title} onClose={onClose}>
    <View style={[common.row,{backgroundColor:palette.paper,borderRadius:16,paddingHorizontal:12,gap:8,minHeight:52}]}>
      <Icon name="search" color={palette.muted}/>
      <TextInput accessibilityLabel={zh?'搜索天气地点':'Find a forecast location'} placeholder={zh?'城市、省份或景点':'City, region or sight'}
        style={{minWidth:0,flex:1,width:0,minHeight:48,fontSize:16,color:palette.ink}} value={query}
        autoComplete="off" autoCorrect={false} onChangeText={edit} maxLength={80} placeholderTextColor={palette.muted}/>
      {!!query&&<IconButton round name="close" label={zh?'清空搜索':'Clear search'} onPress={()=>edit('')}/>}
    </View>
    <T raw kind="small">{zh?'选择离出行地最近的参考点。不同景区的天气可能相差很大。':
      'Choose the closest place to your visit. Conditions can differ across a region.'}</T>
    {!matches.length?<T raw>{zh?'没找到地点，请试试附近的城市或地区。':'No places found. Try a nearby city or region.'}</T>:
      <View style={{borderRadius:22,paddingHorizontal:16,backgroundColor:palette.paper}}>
        {matches.slice(0,limit).map((p,i)=><Pressable key={p.id} accessibilityRole="button"
          accessibilityLabel={p[lang]+' · '+area(p)} onPress={()=>{Keyboard.dismiss();select(p)}}
          style={({pressed})=>[common.row,{minHeight:69,gap:12,paddingVertical:12,borderTopWidth:i?1:0,borderColor:palette.separator,opacity:pressed?.7:1}]}>
          <Icon name={p.area?'pin':'landmark'} size={19} color={p.area?palette.accent:palette.soft}/>
          <View style={{flex:1,gap:4}}>
            <T raw kind="card" style={{fontSize:16,lineHeight:21}}>{p[lang]}</T>
            <T raw kind="small">{area(p)} · {p[zh?'en':'zh']}</T>
          </View>
          <Icon name="chevron" size={16} color={palette.muted}/>
        </Pressable>)}
      </View>}
    {limit<matches.length&&<Button mode="plain" icon="down" onPress={()=>show(limit+24)}>{zh?'加载更多':'Show more'}</Button>}
  </Sheet>;
}
