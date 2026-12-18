import * as Speech from 'expo-speech';

export function canSpeakMandarin() { return true; }
export function speakMandarin(text:string):void {
  if (!text.trim()) return;
  void Speech.stop().then(()=>Speech.speak(text,{language:'zh-CN',rate:.86})).catch(()=>{});
}
