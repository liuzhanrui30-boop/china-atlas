import {templatePreferences,type Preferences,type RouteTemplate} from './planner';

export const guideTabs=['Days','Transit','Stays','Prepare'] as const;
export type GuideState=Pick<Preferences,'start'|'budget'|'people'>&{dated?:boolean;tab?:typeof guideTabs[number]};
export function guideDefaults(template:RouteTemplate,start?:string):GuideState{
  return {dated:!!start,start:start??templatePreferences(template).start,budget:'Comfort',people:1};
}
