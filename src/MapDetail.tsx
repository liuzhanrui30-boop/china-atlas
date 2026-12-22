import {memo} from 'react';
import {G,Path,Rect} from 'react-native-svg';
import detail from '../assets/mapDetail.json';
import type {Box} from './mapLayout';

export const detailAt=2.85;

type Tile={l:number;t:number;r:number;b:number;d:string};
function visible(tiles:Tile[],[x,y,w,h]:Box){
  const left=x*100,top=y*100,right=(x+w)*100,bottom=(y+h)*100;
  return tiles.filter(t=>t.r>=left&&t.l<=right&&t.b>=top&&t.t<=bottom).map(t=>t.d).join('');
}

// The background is orientation only. The itinerary overlay and all taps
// still use the same projected points. Never request street tiles or location.
export const MapDetail=memo(function MapDetail({scale,box}:{scale:number;box:Box}){
  if(scale<detailAt)return null;
  const opacity=Math.min(1,.30+(scale-detailAt)*.14);
  const unit=100/scale;
  const land=visible(detail.land,box),urban=visible(detail.urban,box);
  const roads=scale>=4?visible(detail.roads,box):'';
  const lakes=visible(detail.lakes,box),rivers=visible(detail.river,box);
  return <G pointerEvents="none" transform="scale(0.01)" strokeLinejoin="round" strokeLinecap="round">
    <G opacity={Math.min(.97,opacity)}>
      <Rect x={5800} y={-3900} width={62900} height={50500} fill="#ACDDF1"/>
      {!!land&&<Path d={land} fill="#D8EAD5" fillRule="evenodd" stroke="#94C2C0" strokeWidth={unit*.7}/>}
    </G>
    {!!urban&&<Path d={urban} fill={scale>28?"#EEF3F6":"#F5F0E9"} opacity={Math.min(.96,opacity+.16)} stroke="#EADFD2" strokeWidth={unit*.7}/>}
    {!!roads&&<Path d={roads} fill="none" stroke="#FFFFFF" opacity={.76} strokeWidth={unit*Math.min(2.25,.91+scale/34)}/>}
    {!!lakes&&<Path d={lakes} fillRule="evenodd" fill="#99D5F1" stroke="#90CAEC" strokeWidth={unit*.35}/>}
    {!!rivers&&<Path d={rivers} stroke="#86C4E6" strokeWidth={unit*Math.min(3.2,.8+Math.sqrt(scale)*.14)} fill="none"/>}
  </G>;
});
