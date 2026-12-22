import {memo} from 'react';
import {G,Path} from 'react-native-svg';
import water from '../assets/water.json';

// Map units grow with zoom. Keep rivers readable but always finer than a route.
export const MapWater=memo(function MapWater({scale}:{scale:number}){
  const wide=Math.max(.65,Math.min(1.8,Math.sqrt(scale)*.8))/scale;
  return <G pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
    <Path pointerEvents="none" d={water.lakes} fillRule="evenodd" fill="#94C8E6" stroke="#8EC7E7" strokeWidth={wide*.25}/>
    {scale>.7&&<Path pointerEvents="none" d={water.minor} stroke="#8BC5E1" opacity=".77" fill="none" strokeWidth={wide*.62}/>}
    <Path pointerEvents="none" d={water.rivers} stroke="#80BFDF" opacity=".9" fill="none" strokeWidth={wide}/>
  </G>;
});
