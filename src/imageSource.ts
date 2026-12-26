// Native Metro returns asset IDs. Expo Web may already include dimensions and a URI.
export type PhotoSource = number | string | {uri:string; width?:number; height?:number};
export function imageSource(source:PhotoSource){
  return typeof source==='string'?{uri:source}:source;
}

// With absoluteFill, let Yoga use all four edges of the card. Percentages
// resolve inside its padding, and Image otherwise supplies its intrinsic size.
export const coverSize = process.env.EXPO_OS === 'web'
  ? {width:'100%',height:'100%'} as const
  : {width:'auto',height:'auto'} as const;
