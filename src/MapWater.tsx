import {memo,useEffect,useState,useSyncExternalStore} from 'react';
import {G,Path} from 'react-native-svg';
import {mapSnapshot,type mapMotion} from './mapMotion';
import {afterHomePaint,afterHomePhotos} from './chunks';
import {palette} from './theme';

type Water=typeof import('../assets/water.json');
let water:Water|undefined;

// Map units grow with zoom. Keep rivers readable but always finer than a route.
export const MapWater=memo(function MapWater({scale,whenStill}:{scale:number;whenStill?:ReturnType<typeof mapMotion>['whenStill']}){
  const [loaded]=useState(()=>mapSnapshot(water));
  const data=useSyncExternalStore(loaded.subscribe,loaded.read,loaded.read);
  // Rivers follow a moment after the outline so the map opens sooner.
  useEffect(()=>{
    if(data)return;
    let open=true,cancel:(()=>void)|undefined;
    void Promise.all([afterHomePhotos(),afterHomePaint()]).then(async()=>{
      if(!open)return;
      const file=await import('../assets/water.json');
      water=file.default;
      if(!open)return;
      if(whenStill)cancel=whenStill(()=>loaded.publish(file.default));
      else loaded.publish(file.default);
    }).catch(()=>{});
    return ()=>{open=false;cancel?.()};
  },[data,loaded,whenStill]);
  if(!data)return null;
  const wide=Math.max(.65,Math.min(1.8,Math.sqrt(scale)*.8))/scale;
  return <G pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
    <Path pointerEvents="none" d={data.lakes} fillRule="evenodd" fill={palette.mapWater} stroke={palette.mapRiver} strokeWidth={wide*.25}/>
    {scale>.7&&<Path pointerEvents="none" d={data.minor} stroke={palette.mapRiver} opacity=".77" fill="none" strokeWidth={wide*.62}/>}
    <Path pointerEvents="none" d={data.rivers} stroke={palette.mapRiver} opacity=".9" fill="none" strokeWidth={wide}/>
  </G>;
});
