import {sightTitle} from './sightTitle';
import {durationText} from './durationText';
import {useState} from 'react';
import {Pressable, StyleSheet, TextInput, View} from 'react-native';
import {cities, type CityId, type Place} from './catalog';
import {useLanguage, useTranslate} from './language';
import {chooseEndpoint, endpoints, toggle, type Answers} from './planFlow';
import {fullyClosed} from './notices';
import {budgets, interests, itineraryDays, paces, type Preferences} from './planner';
import {SightArt} from './SightArt';
import {foodNeeds, suitableStop, type FoodNeed} from './travelPreferences';
import {Button, Chip, common, Icon, IconButton, palette, Panel, radius, T} from './ui';

type Props = {answers:Answers; change:(next:Answers)=>void};
const mealLabels: Record<FoodNeed, [string,string]> = {
  halal:['Halal','清真'], vegetarian:['Vegetarian','素食'], allergies:['Allergies','食物过敏'], noSpice:['No spice','不辣'],
};
export const mealLabel=(key:FoodNeed,zh:boolean)=>mealLabels[key][zh?1:0];
export const mobilityLabel=(key:NonNullable<Preferences['mobility']>,zh:boolean)=>
  key==='wheelchair' ? zh?'使用轮椅':'Wheelchair' : zh?'步行受限':'Limited walking';

function Counter({label,value,min,max,set}: {label:string; value?:number; min:number; max:number; set:(n:number)=>void}) {
  return <View style={[common.row,{gap:8,minHeight:56}]}>
    <T raw kind="card" style={{flex:1}}>{label}</T>
    <IconButton label={'− '+label} name="minus" disabled={value===undefined || value<=min} onPress={()=>set(value!-1)}/>
    <T raw kind="card" style={{minWidth:28,textAlign:'center'}}>{value ?? '—'}</T>
    <IconButton label={'+ '+label} name="plus" disabled={(value??0)>=max} onPress={()=>set((value??0)+1)}/>
  </View>;
}

export function Travellers({answers:a,change}:Props) {
  const zh=useLanguage()==='zh';
  const ages=a.childAges ?? [], seniors=a.seniors ?? 0, children=ages.length;
  const adults=a.people===undefined?undefined:a.people-seniors-children;
  const age=(index:number,value:string)=>{
    if(!/^\d{0,2}$/.test(value) || Number(value)>17)return;
    change({...a,childAges:ages.map((previous,i)=>i!==index?previous:value===''?null:Number(value))});
  };
  return <View style={{gap:16}}>
    <Panel style={{gap:6,paddingVertical:8}}>
      <Counter label={zh?'成人':'Adults'} value={adults} min={seniors?0:1} max={20-children-seniors}
        set={n=>change({...a,people:n+children+seniors})}/>
      <View style={common.rule}/>
      <Counter label={zh?'儿童':'Children'} value={a.childAges?.length} min={0} max={20-(adults??1)-seniors}
        set={n=>change({...a,people:(adults??1)+n+seniors,childAges:Array.from({length:n},(_,i)=>ages[i]??null)})}/>
      {children>0 && <>
        <T raw kind="small">{zh?'年龄（0 至 17 岁，可选）':'Ages 0–17 (optional)'}</T>
        <View style={common.wrap}>{ages.map((n,i)=>{
          const label=zh?'儿童 '+(i+1)+' 年龄':'Age of child '+(i+1);
          return <View key={i} style={{gap:4}}>
            <T raw kind="small">{zh?'儿童 '+(i+1):'Child '+(i+1)}</T>
            <TextInput accessibilityLabel={label} keyboardType="number-pad" style={[common.input,{width:76}]}
              maxLength={2} value={n===null?'':String(n)} placeholder="—" placeholderTextColor={palette.muted}
              onChangeText={v=>age(i,v)}/>
          </View>;
        })}</View>
      </>}
      <View style={common.rule}/>
      <Counter label={zh?'年长旅客':'Older travellers'} value={a.seniors} min={adults?0:1} max={20-(adults??0)-children}
        set={n=>change({...a,people:(adults??0)+children+n,seniors:n})}/>
    </Panel>
    <T raw kind="small">{zh?'每人只计一次。未填写时按 1 位成人安排。':'Count each person once. If left blank, we plan for one adult.'}</T>
    <T raw kind="card">{zh?'行动需求':'Mobility'}</T>
    <View style={common.wrap}>{(['wheelchair','limited'] as const).map(key=>
      <Chip key={key} label={mobilityLabel(key,zh)} selected={a.mobility===key}
        onPress={()=>change({...a,mobility:a.mobility===key?undefined:key})}/>)}</View>
    {!!a.mobility && <T raw kind="small">{zh?'避开已知有台阶的景点。出发前请确认无障碍通道。':'We’ll avoid known stairs. Check step-free access before visiting.'}</T>}
  </View>;
}

export function DayChoices({answers:a,change}: Props) {
  const zh=useLanguage()==='zh';
  return <View style={common.stack}>
    <T kind="card">Interests</T>
    <View style={common.wrap}>{interests.map(interest=>
      <Chip key={interest} label={interest} selected={!!a.interests?.includes(interest)}
        onPress={()=>change({...a,interests:toggle(a.interests,interest)})}/>)}</View>
    <T kind="card">Pace</T>
    <View style={common.wrap}>{paces.map(pace=>
      <Chip key={pace} label={pace} selected={a.pace===pace} onPress={()=>change({...a,pace:a.pace===pace?undefined:pace})}/>)}</View>
    <T raw kind="card">{zh?'通常几点出发？':'Usual start time'}</T>
    <View style={common.wrap}>{['07:00','08:00','09:00','10:00','11:00','12:00'].map(startTime=>
      <Chip key={startTime} label={startTime} selected={a.startTime===startTime}
        onPress={()=>change({...a,startTime:a.startTime===startTime?undefined:startTime})}/>)}</View>
    <T raw kind="card">{zh?'饮食需求':'Food needs'}</T>
    <View style={common.wrap}>{foodNeeds.map(key=>
      <Chip key={key} label={mealLabel(key,zh)} selected={!!a.foodNeeds?.includes(key)}
        onPress={()=>change({...a,foodNeeds:toggle(a.foodNeeds,key)})}/>)}</View>
    {!!a.excluded?.length && <T kind="card">Skipped by request</T>}
  </View>;
}

function Endpoint({answers:a,change,arrival}:Props & {arrival:boolean}) {
  const zh=useLanguage()==='zh';
  const label=arrival ? zh?'抵达':'Arrival' : zh?'离开':'Departure';
  const city=arrival?'arrival':'departure', point=arrival?'arrivalPoint':'departurePoint', time=arrival?'arrivalTime':'departureTime';
  const place=zh?'机场或车站（可选）':'Airport or station (optional)';
  const selected=a[city];
  const fallback=endpoints(a)[city];
  return <Panel style={{gap:10}}>
    <T raw kind="card">{label}</T>
    {!selected && fallback && <T raw kind="small">{zh?'默认城市 · ':'Default city · '}{zh?cities[fallback].chinese:cities[fallback].name}</T>}
    <View style={common.wrap}>{a.cities.map(id=>{
      const name=zh?cities[id].chinese:cities[id].name;
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel={label+' · '+name}
        accessibilityState={{selected:selected===id}} aria-pressed={selected===id}
        style={[s.time,selected===id&&s.picked]} onPress={()=>change(chooseEndpoint(a,city,id))}>
        <T raw kind="label">{name}</T>{selected===id && <Icon name="check" size={14}/>}
      </Pressable>;
    })}</View>
    <TextInput accessibilityLabel={label+' · '+place} placeholder={place} placeholderTextColor={palette.muted}
      style={common.input} value={a[point]??''} maxLength={80} onChangeText={value=>change({...a,[point]:value})}/>
    <T raw kind="small">{zh?'大约时间（当地时间）':'Approximate local time'}</T>
    <View style={common.wrap}>{['08:00','12:00','16:00','20:00'].map(value=>
      <Pressable key={value} accessibilityRole="button" accessibilityLabel={label+' '+value}
        accessibilityState={{selected:a[time]===value}} aria-pressed={a[time]===value}
        style={[s.time,a[time]===value&&s.picked]} onPress={()=>change({...a,[time]:a[time]===value?undefined:value})}>
        <T raw kind="label">{value}</T>
      </Pressable>)}</View>
  </Panel>;
}

export function Logistics({answers:a,change}: Props) {
  const zh=useLanguage()==='zh', t=useTranslate();
  return <View style={common.stack}>
    {(['hotel','budget'] as const).map(key=>{
      const label=key==='hotel' ? zh?'酒店档次':'Hotel level' : zh?'日常预算':'Daily budget';
      return <View key={key} style={{gap:8}}>
        <T raw kind="card">{label}</T>
        <View style={common.wrap}>{budgets.map(value=>
          <Pressable key={value} accessibilityRole="button" accessibilityLabel={label+' · '+t(value)}
            accessibilityState={{selected:a[key]===value}} aria-pressed={a[key]===value}
            style={[s.time,a[key]===value&&s.picked]} onPress={()=>change({...a,[key]:a[key]===value?undefined:value})}>
            <T kind="label">{value}</T>{a[key]===value&&<Icon name="check" size={14}/>}
          </Pressable>)}</View>
      </View>;
    })}
    <Endpoint {...{answers:a,change}} arrival/>
    <Endpoint {...{answers:a,change}} arrival={false}/>
    {(a.arrivalTime || a.departureTime) && <T raw kind="small">
      {zh?'抵达后留 1 小时 30 分钟，离开前留 2 小时。请核对实际交通时间。':'Allow 1 hr 30 min after arrival and 2 hr before departure. Check your connections.'}
    </T>}
  </View>;
}

export function MustSee({answers:a,change,form,catalog,favorites}:Props & {form:Preferences;catalog:Place[];favorites:string[]}) {
  const [focus,select]=useState<CityId>(form.arrival);
  const zh=useLanguage()==='zh', t=useTranslate();
  const pin=(id:string)=>change({...a,pins:toggle(a.pins,id)});
  const dates=itineraryDays(form,catalog,a.pins).filter(d=>d.city===focus);
  const options=catalog.filter(p=>p.city===focus && !a.excluded?.includes(p.id) && suitableStop(p,form) &&
    dates.some(d=>!fullyClosed(p.id,d.date)))
    .sort((x,y)=>Number(favorites.includes(y.id))-Number(favorites.includes(x.id)));
  return <View style={common.stack}>
    {a.cities.length>1 && <View style={common.wrap}>{a.cities.map(id=>
      <Chip key={id} label={cities[id].name} selected={focus===id} onPress={()=>select(id)}/>)}</View>}
    {!!a.pins.length && <View style={common.wrap}>{a.pins.map(id=>
      <Button key={id} mode="soft" onPress={()=>pin(id)}>{t(sightTitle(catalog.find(p=>p.id===id)?.name??id))+' ×'}</Button>)}</View>}
    <Panel style={{gap:0,paddingVertical:4}}>
      {options.map((place,i)=>{
        const selected=a.pins.includes(place.id);
        const title=t(sightTitle(place.name));
        const stay=place.outing?.stay?(zh?' · 需另订住宿，往返各留一天':' · Separate stay and a travel day each way'):'';
        return <Pressable accessibilityRole="button" accessibilityLabel={title+stay} aria-pressed={selected}
          accessibilityState={{selected}} onPress={()=>pin(place.id)} key={place.id}
          style={({pressed})=>[common.row,s.sight,!!i&&s.rule,pressed&&{opacity:.65}]}>
          <SightArt place={place}/>
          <View style={{flex:1,gap:2}}>
            <T raw kind="card">{title}</T>
            <T raw kind="small">{favorites.includes(place.id)?'♥ · ':''}{durationText(place.minutes,zh)}{place.reservation?(zh?' · 需提前预约':' · Book ahead'):''}{stay}</T>
          </View>
          <Icon name={selected?'done':'plus'}/>
        </Pressable>;
      })}
      {!options.length && <T raw>{zh?'没有符合条件的景点。':'No matching sights.'}</T>}
    </Panel>
  </View>;
}

const s=StyleSheet.create({
  time:{flexDirection:'row',gap:4,alignItems:'center',justifyContent:'center',paddingHorizontal:14,minWidth:44,minHeight:44,
    borderRadius:radius.round,backgroundColor:palette.paper,borderWidth:1,borderColor:palette.line},
  picked:{backgroundColor:palette.tint,borderColor:palette.accent},
  sight:{minHeight:68,paddingVertical:8},
  rule:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:palette.separator},
});
