import { Pressable, View } from 'react-native';
import {Gallery} from './LiveTools';
import { regions } from './regions';
import { Button, GroupedList, ListRow, spacing, T, Panel,common,Sheet,IconButton,palette } from './ui';
import {useState} from 'react';
import {useLanguage} from './language';
import {regionIdeas,saveDays,savedDays} from './regional';

export function RegionPage({ region, onBack, onCity,onShow,onCopy }: {
  onShow:(en:string,cn:string)=>void; onCopy:(s:string)=>void;
  region: typeof regions[number]; onBack: () => void; onCity: (name: string) => void;
}) {
  const zh=useLanguage()==='zh';
  const {choices,advice,zh:cn}=regionIdeas(region);
  const [days,setDays]=useState(()=>savedDays()[region.id]??[]);
  const [pick,setPick]=useState<number>();
  const [failed,setFailed]=useState(false);
  const change=(next:number[])=>{
    try{saveDays(region.id,next);setDays(next);setFailed(false)}catch{setFailed(true)}
  };
  const name=(i:number)=>zh?choices[i]!.chinese:choices[i]!.name;
  const label=(i:number)=>zh?'第 '+(i+1)+' 天':'Day '+(i+1);
  const summary=[region.name+' · '+region.chinese,...days.map((n,i)=>label(i)+' · '+choices[n]!.name+' / '+choices[n]!.chinese),zh?cn:advice,region.signatureFood].join('\n');
  return <View style={{ gap: spacing.sm }}>
    <Button mode="plain" icon="back" onPress={onBack}>Back</Button>
    <View>
      <T kind="title">{region.name}</T>
      <T kind="small">Suggested stay · {region.stay}</T>
    </View>
    <Panel>
      <T raw kind="card">{zh?'路线怎么选':'How to split your time'}</T>
      <T raw>{zh?cn:advice}</T>
      <T raw kind="small">{zh?'每天选一个重点，自动保存到行程页。请单独核对跨城时间、预约和开放情况。':'Pick one focus per day. Saved in Trips. Check transfer days, reservations and opening dates separately.'}</T>
      {days.map((n,i)=><View key={n} style={common.row}>
        <Pressable accessibilityRole="button" style={{flex:1,minHeight:44}} onPress={()=>setPick(n)}><T raw kind="label">{label(i)}</T><T raw>{name(n)}</T></Pressable>
        {i>0&&<IconButton label={zh?'提前一天':'Move earlier'} name="left" onPress={()=>{const next=[...days];next.splice(i,1);next.splice(i-1,0,n);change(next)}}/>}
        <IconButton label={zh?'移除':'Remove day'} name="close" onPress={()=>change(days.filter(v=>v!==n))}/>
      </View>)}
      {!!days.length&&<Button mode="soft" icon="copy" onPress={()=>onCopy(summary)}>{zh?'复制双语路线':'Copy bilingual plan'}</Button>}
      {failed&&<T style={{color:palette.warning}}>{zh?'未能保存，请检查存储空间':'Could not save. Check device storage.'}</T>}
    </Panel>
    <T raw kind="card">{zh?'点选景点，安排每天的重点':'Choose a place for each day'}</T>
    <GroupedList>{choices.map((item,i)=><ListRow key={item.name} icon={i===3?'landmark':'pin'} title={name(i)}
      subtitle={(i===3?(zh?'室内备选 · ':'Indoor alternative · '):'')+(zh?item.name:item.chinese)}
      value={days.includes(i)?label(days.indexOf(i)):undefined} onPress={()=>setPick(i)}/>)}</GroupedList>
    {pick!==undefined&&<Sheet title={name(pick)} onClose={()=>setPick(undefined)}>
      <Gallery query={choices[pick]!.name+' '+region.name}/>
      <T raw kind="heading" selectable>{choices[pick]!.chinese}</T>
      <T raw>{zh?'这是目的地名称，并非精确上车点或入口，请先确认分馆、入口及当日开放情况。':'This is a place name, not a precise entrance. Confirm the branch, access point and opening hours before leaving.'}</T>
      {!days.includes(pick)&&<Button icon="plus" onPress={()=>{change([...days,pick]);setPick(undefined)}}>{zh?'加入路线 · '+label(days.length):'Add as '+label(days.length)}</Button>}
      {pick===3&&!days.includes(3)&&days.map((n,i)=><Button key={n} mode="soft" onPress={()=>{change(days.map(v=>v===n?3:v));setPick(undefined)}}>{(zh?'替换':'Replace ')+label(i)+' · '+name(n)}</Button>)}
      <Button mode="soft" icon="translate" onPress={()=>{setPick(undefined);onShow(choices[pick]!.name,'请问去'+choices[pick]!.chinese+'怎么走？')}}>{zh?'出示中文问路卡':'Show directions card'}</Button>
      <Button mode="plain" icon="copy" onPress={()=>onCopy(choices[pick]!.chinese)}>{zh?'复制中文名称':'Copy Chinese name'}</Button>
    </Sheet>}
    <GroupedList>
      <ListRow title="Best season" icon="calendar" subtitle={region.bestSeason} />
      <ListRow title="Signature food" icon="food" subtitle={region.signatureFood} />
      <ListRow title="Travel tip" icon="help" subtitle={region.travelTip} />
    </GroupedList>
    <T kind="heading">Representative cities</T>
    <GroupedList>{region.cities.map(city => <ListRow key={city} title={city} icon="explore" onPress={() => onCity(city)} />)}</GroupedList>
  </View>;
}
