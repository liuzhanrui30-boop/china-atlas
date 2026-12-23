import {useState} from 'react';
import {openLink} from './externalLink';
import {Platform,View} from 'react-native';
import {setStringAsync} from 'expo-clipboard';
import {useLanguage} from './language';
import {directions} from './services';
import {amap,apple} from './visit';
import {wayfinding} from './wayfinding';
import {GatePicker} from './GatePicker';
import {Button,common,GroupedList,ListRow,palette,SegmentedControl,Sheet,T} from './ui';

export function Navigate({address:initial,from,hotel,onClose,onGate,openUrl,privateAddress=false}: {
  address:string;from?:string;hotel?:string;onGate?:(pin:string)=>void;onClose:()=>void;openUrl?:(s:string)=>void;privateAddress?:boolean;
}) {
  const lang=useLanguage(),zh=lang==='zh';
  const modes=['Transit','Walk','Drive'] as const;
  const [mode,pick]=useState<typeof modes[number]>('Transit');
  const travelMode=({Transit:'transit',Walk:'walking',Drive:'driving'} as const)[mode];
  const [start,chooseStart]=useState('now');
  const [override,change]=useState<{from:string;pin:string}>();
  const [screen,display]=useState<'route'|'driver'|'gate'>('route');
  const [info,showInfo]=useState(false);
  const [message,status]=useState('');
  const address=override?.from===initial?override.pin:initial;
  const match=wayfinding(address,zh);
  const currentGate=match?.choice?.list[match.index??0];
  const origins:{id:string;name:string;value?:string}[]=[{id:'now',name:'My location'}];
  if(from&&from!==address)origins.push({id:'prior',name:'Previous stop',value:from});
  if(hotel&&hotel!==from&&hotel!==address)origins.push({id:'stay',name:zh?'酒店':'Hotel',value:hotel});
  const current=origins.find(item=>item.id===start)??origins[0]!;
  const origin=current.value;
  const launch=openUrl??(url=>void openLink(url).catch(()=>status(zh?'无法打开地图。':'Could not open this map.')));
  const fallback=zh?'请长按地址复制。':'Select the address to copy it.';
  const copy=()=>void setStringAsync(address)
    .then(ok=>status(ok?(zh?'地址已复制':'Address copied'):fallback)).catch(()=>status(fallback));
  const feedback=!!message&&<View accessibilityLiveRegion="polite"><T raw kind="label">{message}</T></View>;
  const back=()=>{status('');display('route')};
  if(screen==='gate')return <GatePicker address={address} onClose={back} onPick={pin=>{
    change({pin,from:initial});onGate?.(pin);back();
  }}/>;
  if(screen==='driver')return <Sheet title={zh?'出示给司机':'Show to driver'} compact onClose={back}>
    <T raw kind="card">麻烦送我到</T>
    <T raw selectable kind="title" style={{fontSize:34,lineHeight:47,letterSpacing:0}}>{address}</T>
    <T raw kind="card">请在附近方便下车的地方停车，谢谢！</T>
    {currentGate&&<T raw>{currentGate[lang]}</T>}
    <Button mode="soft" icon="copy" onPress={copy}>{zh?'复制地址':'Copy address'}</Button>
    {feedback}
  </Sheet>;
  return <Sheet title="Navigate" onClose={onClose}>
    <View style={{gap:8}}>
      {currentGate&&<T raw kind="label" style={{color:palette.accent}}>{currentGate[lang]}</T>}
      <T raw selectable kind="heading" style={{lineHeight:31}}>{address}</T>
      {!!match?.choice&&<Button mode="soft" icon="ticket" onPress={()=>display('gate')}>
        {zh?'对照票面选入口':'Match your ticket'}
      </Button>}
      <View style={[common.wrap,{gap:8}]}>
        <Button mode="plain" icon="copy" onPress={copy}>{privateAddress?(zh?'复制地址':'Copy address'):'Copy Chinese address'}</Button>
        <Button mode="plain" icon="expand" onPress={()=>{status('');display('driver')}}>Show to driver</Button>
      </View>
      {feedback}
      {privateAddress&&<T raw kind="small">{zh?'仅在打开地图时，才会将上方地点传给所选地图。':
        'Only the place above is shared with the map you open.'}</T>}
    </View>
    <GroupedList>
      <ListRow title="Amap (高德)" icon="pin" subtitle="Open this destination, confirm the entrance and tap directions." onPress={()=>launch(amap(address))}/>
    </GroupedList>
    <T kind="card">Route in another map</T>
    {origins.length>1&&<View style={{gap:8}}>
      <SegmentedControl options={origins.map(item=>item.name)} value={current.name} onChange={key=>chooseStart(origins.find(item=>item.name===key)!.id)}/>
      {!!origin&&<T raw kind="small">{zh?'从 ':'From '}{origin}</T>}
      {current.id==='stay'&&<T raw kind="small">{Platform.OS==='android'
        ?zh?'仅在使用 Google 地图规划路线时发送酒店起点。':'Only a Google Maps route includes your hotel as the starting point.'
        :zh?'打开以下地图时会将酒店地址作为起点传给所选地图应用。':'Opening a map below shares your saved hotel address with that map as the starting point.'}</T>}
    </View>}
    <SegmentedControl options={modes} value={mode} onChange={pick}/>
    <GroupedList>
      {Platform.OS==='android'?<ListRow title={zh?'本机地图':'Maps on this device'} icon="map" subtitle={zh?'没有可用应用时，在高德搜索目的地。':'If no app is available, search in Amap.'} onPress={()=>launch('geo:0,0?q='+encodeURIComponent(address))}/>:
        <ListRow title="Apple Maps" icon="map" onPress={()=>launch(apple(address,travelMode,origin))}/>}
      <ListRow title="Google Maps" icon="map" subtitle={Platform.OS==='android'?(zh?'未安装时，改用本机地图或高德搜索目的地。':'If unavailable, search for the destination in a local map or Amap.'):undefined} onPress={()=>launch(directions(address,travelMode,origin))}/>
    </GroupedList>
    {match&&!match.choice&&<View style={{gap:8}}>
      <Button icon={info?'up':'down'} mode="soft" onPress={()=>showInfo(!info)}>{zh?'到达提示':'Arrival tips'}</Button>
      {info&&<>
        <T raw>{match.tip}</T>
        {match.source&&<Button mode="plain" icon="external" onPress={()=>launch(match.source!)}>
          {zh?'查看参考资料':'View source'}
        </Button>}
      </>}
    </View>}
    <T kind="small" style={{color:palette.muted}}>The map app handles location and live directions. Availability varies by city and network. Check the entrance before you leave.</T>
  </Sheet>;
}
