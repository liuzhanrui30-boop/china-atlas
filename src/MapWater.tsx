import {memo,useEffect,useState} from 'react';
import {G,Path} from 'react-native-svg';
import {palette} from './theme';

type Water=typeof import('../assets/water.json');
let water:Water|undefined;

// Map units grow with zoom. Keep rivers readable but always finer than a route.
export const MapWater=memo(function MapWater({scale}:{scale:number}){
  const [ready,show]=useState(!!water);
  // Rivers follow a moment after the outline so the map opens sooner.
  useEffect(()=>{
    if(water)return;
    let open=true;
    void import('../assets/water.json').then(file=>{water=file.default;if(open)show(true)}).catch(()=>{});
    return ()=>{open=false};
  },[]);
  if(!ready||!water)return null;
  const wide=Math.max(.65,Math.min(1.8,Math.sqrt(scale)*.8))/scale;
  return <G pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
    <Path pointerEvents="none" d={water.lakes} fillRule="evenodd" fill={palette.mapWater} stroke={palette.mapRiver} strokeWidth={wide*.25}/>
    {scale>.7&&<Path pointerEvents="none" d={water.minor} stroke={palette.mapRiver} opacity=".77" fill="none" strokeWidth={wide*.62}/>}
    <Path pointerEvents="none" d={water.rivers} stroke={palette.mapRiver} opacity=".9" fill="none" strokeWidth={wide}/>
  </G>;
});
