import { regionPhotos, type RegionMedia } from './regionPhotos';
import { places, type Place } from './catalog';
import { related } from './visit';
import { sightAttribution, sightPhoto } from './sightPhotos';

export type { RegionMedia };
export const images: Record<string, RegionMedia> = { ...regionPhotos };
export const illustrations: Record<string, Place> = {};
// Where a city guide and a regional stop describe the same place, reuse its licensed asset.
for (const [key,id] of Object.entries(related)) {
  if (images[key]) continue;
  const sight=places.find(p=>p.id===id);
  if (!sight) continue;
  const credit=sightAttribution(sight), source=sightPhoto(sight);
  if (credit && source!==undefined) images[key]={source,url:credit.original,artist:credit.author,license:credit.license,terms:credit.terms};
  else if (source===undefined) illustrations[key]=sight;
}

// A live Commons search can still return the former building after the museum moved.
export function suitableMedia(tag:string|undefined,title:string){
  return (tag!=='hh-museum'&&tag!=='nm3') || !/^File:Inner Mongolia Museum\.jpg$/i.test(title.replaceAll('_',' '));
}

export const films:Record<string,RegionMedia>={
  ah0:{source:require('../assets/regions/ah0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Hu%C3%A1ngsh%C4%81n.ogv","artist":"Thomas LOMBARD","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  hk0:{source:require('../assets/regions/hk0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Timelapse_ferry.ogv","artist":"Clément Bucco-Lechat","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  sh0:{source:require('../assets/regions/sh0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Shanghai_Bund,_Lujiazui_Skyline_Timelapse.webm","artist":"Yigang Yu","license":"CC0","terms":"https://creativecommons.org/publicdomain/zero/1.0/deed.en"}},
};
