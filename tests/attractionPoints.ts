import type {Point} from '../src/sightGuides';

// Operator's WGS84 references, 26 December 2026. The Ming Tombs
// coordinate identifies the Sacred Way only. All other L3 IDs stay open.
export const attractionPoints:Readonly<Record<string,Point|undefined>>={
  'shanghai-disneyland':[121.657,31.144],
  'universal-beijing':[116.67886,39.85632],
  'tiananmen-square':[116.391392,39.904567],
  'ming-tombs':[116.2175,40.253333],
  'hong-kong-disneyland':[114.043333,22.313333],
  'chimelong-paradise':[113.326913,23.004355],
  'chimelong-safari':[113.3093,23.0056],
  'chimelong-ocean-kingdom':[113.53,22.1001],
};
