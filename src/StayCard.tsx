import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Button, common, T } from './ui';
import {documentReason,numberWarning} from './backupText';
import { useLanguage, useTranslate } from './language';
export function StayCard({value,save,show}:{value:string;save:(text:string)=>void;show:(text:string)=>void}) {
  const [editing,setEditing]=useState(false), [draft,setDraft]=useState(value);
  const t=useTranslate();
  const zh=useLanguage()==='zh',blocked=!!documentReason(draft);
  return <View style={{gap:8}}>{!editing && !value?<Button mode="plain" icon="bed" onPress={()=>setEditing(true)}>Add hotel address</Button>:<T kind="card">Hotel address</T>}
    {editing ? <>
      <TextInput multiline maxLength={320} value={draft} onChangeText={setDraft} accessibilityLabel={t('Hotel name and address in Chinese')} placeholder={t('Hotel name and address in Chinese')} style={common.input}/>
      {blocked&&<T raw kind="small">{numberWarning(zh)}</T>}
      <Button disabled={!draft.trim()||blocked} icon="check" onPress={()=>{save(draft.trim());setEditing(false);}}>Save hotel address</Button>
      {!!value&&<Button mode="plain" icon="trash" onPress={()=>{save('');setDraft('');setEditing(false);}}>Remove address</Button>}
      <Button mode="plain" onPress={()=>{setDraft(value);setEditing(false);}}>Cancel</Button>
    </> : !!value && <><T raw selectable>{value}</T><Button icon="translate" onPress={()=>show(value)}>Show to driver</Button>
      <Button mode="plain" onPress={()=>{setDraft(value);setEditing(true);}}>Edit address</Button></>}
  </View>;
}
