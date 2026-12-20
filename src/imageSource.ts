// Native Metro returns asset IDs. Expo Web may already include dimensions and a URI.
export type PhotoSource = number | string | {uri:string; width?:number; height?:number};
export function imageSource(source:PhotoSource){
  return typeof source==='string'?{uri:source}:source;
}
