import {Linking} from 'react-native';
import {openAndroidLink} from './androidIntents';
export const openLink=(url:string)=>openAndroidLink(url,Linking);
