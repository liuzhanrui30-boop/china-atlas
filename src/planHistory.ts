import {backStep, type Flow} from './planFlow';

type Cursor = {visit:string; index:number};
type State = {planCursor?:Cursor};
type BrowserHistory = Pick<History,'state'|'pushState'|'replaceState'|'go'>;
export type PlanNavigation = {
  back:()=>void;
  pop?:(state:State|null)=>boolean;
  finish?:(hasCaller:boolean,open:()=>void)=>void;
};

// Work back from the latest answers, including quiz questions and the snapshot
// behind a summary edit. A continued plan can start in a different document.
export function planTrail(flow:Flow, editing:boolean) {
  const trail:Flow[]=[];
  for(let frame:Flow|undefined=flow;frame;frame=backStep(frame,editing)) trail.unshift(frame);
  return trail;
}

// Only an opaque visit and a position are stored in history. Keep the ordinary
// router entry (including its caller depth) and the user's answers separate.
export function planHistory(history:BrowserHistory, path:string, editing:boolean,
  display:(flow:Flow)=>void, leave:()=>void) {
  const initial:Cursor|undefined=history.state?.planCursor;
  const visit=initial?.visit ?? Math.random().toString(36).slice(2);
  let index=initial?.index ?? 0;
  let frames:Flow[]=[];
  let leaving:(()=>void)|undefined;
  function write(i:number, push:boolean) {
    const state={...history.state,planCursor:{visit,index:i}};
    const url=i ? path+'#plan-'+i : path;
    if (push) history.pushState(state,'',url);
    else history.replaceState(state,'',url);
  }
  function navigate(flow:Flow, render=true) {
    frames=planTrail(flow,editing);
    const target=frames.length-1;
    if (target<index) {
      // Picking a suggestion, completing an edit or starting again returns
      // to an existing entry. The pop will render the newly chosen answers.
      history.go(target-index);
      return;
    }
    if (target>index && !history.state?.planCursor) write(index,false);
    while(index<target) write(++index,true);
    if (render) display(flow);
  }
  function exit() {
    if (!index) return leave();
    leaving=leave;
    history.go(-index);
  }
  function back() {
    if (frames.length && index) history.go(-1);
    else exit();
  }
  function pop(state:State|null) {
    if (leaving) {
      const done=leaving;
      leaving=undefined;
      done();
      return true;
    }
    const cursor=state?.planCursor;
    if (cursor?.visit!==visit) return false;
    const target=cursor.index;
    if (!frames.length) {
      // Back on the resume prompt after reload exits the whole previous visit.
      index=target;
      exit();
      return true;
    }
    const frame=frames[target];
    if (!frame) {
      // A restart or changing an earlier answer invalidates the old Forward path.
      if (index!==target) history.go(index-target);
      return true;
    }
    index=target;
    display(frame);
    return true;
  }
  function finish(hasCaller:boolean, open:()=>void) {
    // Push the itinerary from its caller, discarding the whole question branch
    // in both directions. A direct /plan/ visit has no in-app entry beneath it.
    const distance=index+Number(hasCaller);
    if (!distance) return open();
    leaving=open;
    history.go(-distance);
  }
  return {navigate,back,pop,finish};
}
