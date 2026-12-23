import {templatePreferences,type Preferences,type RouteTemplate} from './planner';

export const guideTabs=['Days','Transit','Stays','Prepare'] as const;
export type GuideState=Pick<Preferences,'start'|'budget'|'people'>&{tab?:typeof guideTabs[number]};
export function guideDefaults(template:RouteTemplate,start?:string):GuideState{
  return {start:start??templatePreferences(template).start,budget:'Comfort',people:1};
}
