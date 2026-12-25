import {memo,useState,useEffect,useMemo,useSyncExternalStore} from 'react';
import {G,Path,Rect} from 'react-native-svg';
import {MapWater} from './MapWater';
import {afterHomePhotos} from './chunks';
import {palette} from './theme';
import type {Box} from './mapLayout';
import {mapSnapshot, type mapMotion} from './mapMotion';

export const detailAt=2.85;

type Detail=typeof import('../assets/mapDetail.json');
let atlas:Detail|undefined;
// A regional focus gives the local chunk the duration of the glide to
// arrive. Loading alone never changes the picture under a finger.
export async function loadDetail() {
  await afterHomePhotos();
  atlas??=(await import('../assets/mapDetail.json')).default;
}
// On web, the first screen only needs the overview. The worker downloads
// this chunk with the rest of the offline shell. Native bundles it locally.
type WhenStill = ReturnType<typeof mapMotion>['whenStill'];
function useDetail(whenStill?:WhenStill){
  const [loaded]=useState(()=>mapSnapshot(atlas));
  const data=useSyncExternalStore(loaded.subscribe,loaded.read,loaded.read);
  useEffect(()=>{
    if(data)return;
    let alive=true,retry:ReturnType<typeof setTimeout>|undefined;
    let attempt=0, cancel:(()=>void)|undefined;
    async function load(){
      try{
        await loadDetail();
        // Fetch immediately. If a gesture has begun, keep its existing
        // artwork until the camera can install the new paths in one pass.
        if(alive){
          if(whenStill)cancel=whenStill(()=>loaded.publish(atlas));
          else loaded.publish(atlas);
        }
      }catch{
        if(alive&&++attempt<3)retry=setTimeout(load,1300*attempt);
      }
    }
    void load();
    const recover=()=>{if(!atlas){clearTimeout(retry);void load()}};
    if(typeof window!=='undefined')window.addEventListener?.('online',recover);
    return ()=>{
      alive=false;cancel?.();clearTimeout(retry);
      if(typeof window!=='undefined')window.removeEventListener?.('online',recover);
    };
  },[data,loaded,whenStill]);
  return data;
}

type Tile={l:number;t:number;r:number;b:number;d:string};
function visible(tiles:Tile[],[x,y,w,h]:Box){
  const left=x*100,top=y*100,right=(x+w)*100,bottom=(y+h)*100;
  return tiles.filter(t=>t.r>=left&&t.l<=right&&t.b>=top&&t.t<=bottom).map(t=>t.d).join('');
}

// The background is orientation only. The itinerary overlay and all taps
// still use the same projected points. Never request street tiles or location.
export const MapDetail=memo(function MapDetail({scale,box,whenStill}:{scale:number;box:Box;whenStill?:WhenStill}){
  const detail=useDetail(whenStill);
  const paths=useMemo(()=>detail ? {
    land:visible(detail.land,box), urban:visible(detail.urban,box),
    lakes:visible(detail.lakes,box), rivers:visible(detail.river,box),
  } : undefined,[detail,box]);
  const roads=useMemo(()=>detail && scale>=4 ? visible(detail.roads,box) : '',[detail,box,scale>=4]);
  if(!paths)return <MapWater scale={scale} whenStill={whenStill}/>;
  const opacity=Math.min(1,.30+(scale-detailAt)*.14);
  const unit=100/scale;
  const {land,urban,lakes,rivers}=paths;
  return <G pointerEvents="none" transform="scale(0.01)" strokeLinejoin="round" strokeLinecap="round">
    <G opacity={Math.min(.97,opacity)}>
      <Rect x={5800} y={-3900} width={62900} height={50500} fill={palette.mapSea}/>
      {!!land&&<Path d={land} fill={palette.mapLand} fillRule="evenodd" stroke={palette.mapCoast} strokeWidth={unit*.7}/>}
    </G>
    {!!urban&&<Path d={urban} fill={palette.mapUrban} opacity={Math.min(.96,opacity+.16)} stroke={palette.mapCoast} strokeWidth={unit*.7}/>}
    {!!roads&&<Path d={roads} fill="none" stroke={palette.mapRoad} opacity={.76} strokeWidth={unit*Math.min(2.25,.91+scale/34)}/>}
    {!!lakes&&<Path d={lakes} fillRule="evenodd" fill={palette.mapWater} stroke={palette.mapRiver} strokeWidth={unit*.35}/>}
    {!!rivers&&<Path d={rivers} stroke={palette.mapRiver} strokeWidth={unit*Math.min(3.2,.8+Math.sqrt(scale)*.14)} fill="none"/>}
  </G>;
});
