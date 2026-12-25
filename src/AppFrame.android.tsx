import {useEffect, useRef, useState, type ComponentRef} from 'react';
import {Appearance, Keyboard, View, useWindowDimensions, type ViewProps} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {savedAppearance} from './theme';
import {read,write} from './storage';
import {firstOpen} from './tripCompletion';

// adjustResize handles non-overlaid keyboards. Under edge-to-edge the system
// may leave the window full height. Reserve only the intersecting part.
export function AppFrame({style,...props}:ViewProps){
  const frame=useRef<ComponentRef<typeof View>>(null);
  const [overlap,set]=useState(0);
  const {width,fontScale}=useWindowDimensions();
  const desktop=width>=945&&width/fontScale>=930;
  const insets=useSafeAreaInsets();
  function measure(){
    frame.current?.measureInWindow((_,top,_width,height)=>{
      const keyboard=Keyboard.metrics();
      set(keyboard?Math.max(0,Math.min(height,top+height-keyboard.screenY)):0);
    });
  }
  useEffect(()=>{
    firstOpen({read,write},Date.now());
    const choice=savedAppearance();
    if(choice!=='system')Appearance.setColorScheme(choice);
    const show=Keyboard.addListener('keyboardDidShow',measure);
    const hide=Keyboard.addListener('keyboardDidHide',()=>set(0));
    return ()=>{show.remove();hide.remove()};
  },[]);
  return <View ref={frame} collapsable={false} onLayout={measure} style={style}>
    <View {...props} style={{flex:1,marginBottom:Math.max(overlap,desktop?insets.bottom:0),
      marginTop:desktop?insets.top:0,marginLeft:insets.left,marginRight:insets.right}}/>
  </View>;
}
