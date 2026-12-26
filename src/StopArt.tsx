import {Image,StyleSheet,View,type ViewStyle} from 'react-native';
import type {Place} from './catalog';
import {images,illustrations} from './regionMedia';
import {SightArt} from './SightArt';
import {DiscoverPhoto} from './DiscoverPhoto';
import {sightPhoto} from './sightPhotos';
import {coverSize} from './imageSource';

type Frame=Pick<ViewStyle,'width'|'height'|'borderRadius'|'opacity'|'backgroundColor'>;

// A regional stop and its city sight share the same illustration when there is no photo.
export function StopArt({stop,style,label}:{stop:Place|string;style?:Frame;label?:string}){
  if(typeof stop!=='string')return <DiscoverPhoto cover={{place:stop}} style={style}>
    {!sightPhoto(stop)&&<SightArt place={stop} hero/>}
  </DiscoverPhoto>;
  const source=images[stop]?.source;
  if(source!==undefined)return <Image testID={'photo-slot-'+stop} accessible={!!label} accessibilityLabel={label} source={source}
    style={style??[StyleSheet.absoluteFill,coverSize]}/>;
  const place=illustrations[stop];
  if(!place)return null;
  return <View pointerEvents="none" accessible={!!label} accessibilityLabel={label}
    style={[style??StyleSheet.absoluteFill,{overflow:'hidden'}]}>
    <SightArt place={place} hero/>
  </View>;
}
