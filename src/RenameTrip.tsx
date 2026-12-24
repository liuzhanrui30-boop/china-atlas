import {useState} from 'react';
import {TextInput} from 'react-native';
import {useLanguage} from './language';
import {documentReason,numberWarning} from './backupText';
import {cleanName,nameLimit} from './tripNames';
import {Button,Sheet,T,common} from './ui';

export function RenameTrip({title,onSave,onClose}:{title:string;onSave:(name:string)=>boolean;onClose:()=>void}){
  const zh=useLanguage()==='zh';
  const [value,edit]=useState(title),[failed,warn]=useState(false);
  const name=cleanName(value),long=Array.from(name).length>nameLimit;
  const blocked=!!documentReason(name);
  const label=zh?'行程名称':'Trip name';
  const save=()=>{
    if(!name||long||blocked)return;
    if(onSave(name))onClose();
    else warn(true);
  };
  return <Sheet title={zh?'重命名':'Rename'} compact form onClose={onClose}>
    <T raw kind="label">{label}</T>
    <TextInput accessibilityLabel={label} value={value} style={common.input} autoFocus selectTextOnFocus
      autoComplete="off" autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={save}
      onChangeText={text=>{warn(false);edit(text)}}/>
    {long&&<T raw kind="small">{zh?'请使用 '+nameLimit+' 个字以内的名称。':'Use up to '+nameLimit+' characters.'}</T>}
    {failed&&<T raw kind="small">{zh?'名称未保存。请重新打开行程后重试。':'Couldn’t save the name. Reopen the trip and try again.'}</T>}
    {blocked&&<T raw kind="small">{numberWarning(zh)}</T>}
    <Button style={{alignSelf:'stretch'}} disabled={!name||long||blocked} onPress={save}>{zh?'保存':'Save'}</Button>
  </Sheet>;
}
