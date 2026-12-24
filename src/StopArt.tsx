import {Image,StyleSheet,View,type ViewStyle} from 'react-native';
import type {Place} from './catalog';
import {images,illustrations} from './regionMedia';
import {SightArt} from './SightArt';
import {sightPhoto} from './sightPhotos';

type Frame=Pick<ViewStyle,'width'|'height'|'borderRadius'|'opacity'|'backgroundColor'>;

// A regional stop and its city sight share the same illustration when there is no photo.
export function StopArt({stop,style,label}:{stop:Place|string;style?:Frame;label?:string}){
  const source=typeof stop==='string'?images[stop]?.source:sightPhoto(stop);
  if(source!==undefined)return <Image accessible={!!label} accessibilityLabel={label} source={source}
    style={style??[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>;
  const place=typeof stop==='string'?illustrations[stop]:stop;
  if(!place)return null;
  return <View pointerEvents="none" accessible={!!label} accessibilityLabel={label}
    style={[style??StyleSheet.absoluteFill,{overflow:'hidden'}]}>
    <SightArt place={place} hero/>
  </View>;
}
