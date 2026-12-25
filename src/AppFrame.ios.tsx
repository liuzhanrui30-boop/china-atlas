import {useEffect,useMemo,useRef} from 'react';
import {Appearance,Keyboard,PanResponder,View,type ViewProps} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {edgeBack} from './edgeBack';
import {isDark} from './theme';
import {recordFirstOpen} from './tripReview.ios';

export function AppFrame({onAccessibilityEscape,style,...props}:ViewProps){
  const {left,right}=useSafeAreaInsets();
  const action=useRef(onAccessibilityEscape);
  action.current=onAccessibilityEscape;
  const back=()=>{
    if(Keyboard.isVisible())Keyboard.dismiss();
    else action.current?.();
  };
  const pan=useMemo(()=>PanResponder.create(edgeBack(back,left)),[left]);
  useEffect(()=>{
    recordFirstOpen();
    // Match keyboard and native controls to the palette captured at launch.
    Appearance.setColorScheme(isDark()?'dark':'light');
  },[]);
  return <View {...props} style={[style,{marginLeft:left,marginRight:right}]}
    {...(onAccessibilityEscape?pan.panHandlers:{})}
    onAccessibilityEscape={onAccessibilityEscape?back:undefined}/>;
}
