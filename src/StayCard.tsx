import { useState } from 'react';
import { TextInput } from 'react-native';
import { Button, common, Panel, T } from './ui';
import { useTranslate } from './language';
export function StayCard({value,save,show}:{value:string;save:(text:string)=>void;show:(text:string)=>void}) {
  const [editing,setEditing]=useState(!value), [draft,setDraft]=useState(value);
  const t=useTranslate();
  return <Panel><T kind="card">Hotel address</T>
    {editing ? <>
      <TextInput multiline maxLength={320} value={draft} onChangeText={setDraft} accessibilityLabel={t('Hotel name and address in Chinese')} placeholder={t('Hotel name and address in Chinese')} style={common.input}/>
      <Button disabled={!draft.trim()} icon="check" onPress={()=>{save(draft.trim());setEditing(false);}}>Save hotel address</Button>
      {!!value && <Button mode="plain" onPress={()=>{setDraft(value);setEditing(false);}}>Cancel</Button>}
    </> : <><T raw selectable>{value}</T><Button icon="translate" onPress={()=>show(value)}>Show to driver</Button>
      <Button mode="plain" onPress={()=>{setDraft(value);setEditing(true);}}>Edit address</Button></>}
  </Panel>;
}
