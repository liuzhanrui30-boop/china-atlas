type Action=()=>void;
type Page={route:{name:string};depth:number};

// Only committed presses reach JavaScript. A root press falls through to Android.
export function activityBack(screen:Page,actions:{sheet?:Action;planner?:Action;page:Action}){
  return handleBack({...actions,page:screen.depth||screen.route.name!=='discover'?actions.page:undefined});
}

// React Native routes Back to the frontmost Modal instead of BackHandler.
// Each window owns one decision. A nested modal cannot also pop its parent.
export function handleBack(actions:{detail?:Action;sheet?:Action;planner?:Action;page?:Action}){
  const first=actions.detail??actions.sheet??actions.planner??actions.page;
  if(!first)return false;
  first();
  return true;
}
