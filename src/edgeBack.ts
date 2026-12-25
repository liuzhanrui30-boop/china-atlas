import type {PanResponderCallbacks} from 'react-native';

// Retain the original screen position. PanResponder resets dx when it takes
// the responder from a child. A cancellation or second finger never goes back.
export function edgeBack(back:()=>void,left=0):PanResponderCallbacks{
  let start:{x:number;y:number}|undefined;
  return {
    onStartShouldSetPanResponderCapture:({nativeEvent:{touches}})=>{
      const point=touches[0];
      start=touches.length===1&&point&&point.pageX<=left+22?{x:point.pageX,y:point.pageY}:undefined;
      return false;
    },
    onMoveShouldSetPanResponderCapture:(_,move)=>{
      if(move.numberActiveTouches!==1||Math.abs(move.dy)>Math.max(10,move.dx))start=undefined;
      return !!start&&move.dx>10&&move.dx>Math.abs(move.dy)*1.5;
    },
    onPanResponderStart:(_,move)=>{if(move.numberActiveTouches>1)start=undefined},
    onPanResponderTerminate:()=>{start=undefined},
    onPanResponderRelease:({nativeEvent})=>{
      const from=start;
      start=undefined;
      if(!from)return;
      const end=nativeEvent.changedTouches[0]??nativeEvent;
      const dx=end.pageX-from.x;
      if(dx>=60&&dx>Math.abs(end.pageY-from.y)*1.5)back();
    },
  };
}
