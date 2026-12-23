import {Rolling} from './ui';
import { useMemo, useRef, useState } from 'react';
import { ToolGlyph } from './TravelArt';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { cityPhotos } from './cityPhotos';
import { easierOrder } from './routeOptions';
import { TravelDates } from './TravelDates';
import { cities, type CityId, type Place } from './catalog';
import { budgets, buildTrip, chinaDate, interests, maxCities, minimumTripDays, nextDate, paces, preferencesError, resolvePins, setCities, tripRoute, withDuration, type Preferences } from './planner';
import { useLanguage, useTranslate } from './language';
import { Button, Callout, Chip, common, GroupedList, Icon, IconButton, ListRow, palette, Panel, PhotoShade, Sheet, T, type IconName } from './ui';
import { CityChoices } from './CityChoices';
import { holidayWarnings } from './holidays';
import { StayEditor } from './StayEditor';
import { CostSummary } from './CostSummary';
import { estimateTrip,rangeCny } from './estimate';
import { SightArt } from './SightArt';

export function Planner({ onBack, initial, edit, onBuild, catalog, initialPins, favorites }: {
  onBack:()=>void; initial: Preferences; edit: boolean; onBuild: (preferences: Preferences, mustSee: string[]) => void;
  catalog: Place[]; initialPins: string[]; favorites: string[];
}) {
  const [pins, setPins] = useState(initialPins);
  const [sheet, open] = useState<'cities'|'personal'|'pins'|'nights'|'warnings'|'order'>();
  const [focus, setFocus] = useState<CityId>();
  const zh = useLanguage()==='zh';
  const {width,height} = useWindowDimensions();
  const small = width<360 || height<710;
  const close = ()=>open(undefined);

  const [form,updateForm]=useState(initial);
  // Keep one anchor throughout a sequence of date edits, so +/- is reversible.
  const anchor=useRef(initial);
  const setForm=(next:Preferences)=>{
    if(next.allocation!==form.allocation||tripRoute(next).join()!==tripRoute(form).join())anchor.current=next;
    updateForm(next);
  };
  const resize=(days:number)=>updateForm({...form,days,allocation:withDuration(anchor.current,days).allocation});
  const t = useTranslate();
  const error = preferencesError(form);
  const today = chinaDate();
  const past = form.start < today;
  const people=form.people??1;
  const pinConflict = pins.some(id => !catalog.some(place => place.id === id && form.cities.includes(place.city)));
  const {missing,suggestion,move}=useMemo(()=>resolvePins(form,pinConflict?[]:pins,catalog),[form,pinConflict,pins,catalog]);
  const busy = past?[]:holidayWarnings(form.start,nextDate(form.start,form.days-1),zh);
  const canBuild = !error && !pinConflict && !missing.length && (!past || edit);
  const route = tripRoute(form).map(city => t(cities[city].name)).join(' → ');
  const roundTrip = form.arrival === form.departure;
  const minimum = minimumTripDays(form);
  const suggestionOrder = useMemo(()=>easierOrder(form),[form]);
  const firstCity = focus && form.cities.includes(focus)?focus:form.arrival;
  const byName = (id:string)=>t(catalog.find(place=>place.id===id)?.name??id);
  const pinned = pins.length ? (zh ? '已选 '+pins.length+' 处' : pins.length+' selected') : '';
  const draft=!error?buildTrip(form,catalog,pins):undefined;
  const ready=canBuild?draft:undefined;
  const estimate=ready?estimateTrip(ready,catalog):undefined;
  const stops = ready?.days.flatMap(day=>day.stops)??[];
  const legs=ready?.days.filter(day=>day.rail).length??0;
  const togglePin = (id:string)=>setPins(items=>items.includes(id)?items.filter(k=>k!==id):[...items,id]);
  const buttons = (label:string, icon:IconName, text:string, action:()=>void)=>
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={action}
      style={({pressed})=>[common.row,{minHeight:56,paddingVertical:8},pressed && {opacity:.65}]}>
      <ToolGlyph icon={icon} size={34}/>
      <View style={{flex:1,gap:3}}>
        <T kind="card">{label}</T>
        {!!text && <T raw kind="small">{text}</T>}
      </View>
      <Icon name="chevron" size={17} color={palette.muted}/>
    </Pressable>;
  const toggleCity = (city: CityId) => {
    const selected = form.cities.includes(city) ? form.cities.filter(id => id !== city) : [...form.cities, city];
    if (selected.length) setForm(setCities(form, selected));
  };
  const chooseEnd = (city: CityId, arrival: boolean) => {
    if(!arrival)setForm({...form,allocation:undefined,departure:city});
    else setForm({...form,allocation:undefined,arrival:city,departure:form.arrival===form.departure?city:form.departure});
  };
  return <View style={{gap:small?8:12}}>
    <View style={[common.row,{marginBottom:2}]}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <T kind="title" style={{fontSize:width<370?22:28,lineHeight:34,flex:1}}>{edit?'Adjust your trip':'Plan your trip'}</T>
    </View>
    <Panel style={{padding:0,overflow:'hidden',gap:0}}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Edit cities')} onPress={()=>open('cities')}
        style={({pressed})=>[{minHeight:width>650?184:small?95:127,justifyContent:'flex-end',padding:small?12:16,gap:small?8:16,backgroundColor:palette.night},pressed&&{opacity:.85}]}>
        <Image source={cityPhotos[form.arrival]} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
        <PhotoShade strong id="planner"/>
        <View style={{alignSelf:'flex-start',backgroundColor:palette.paper,borderRadius:22,paddingVertical:8,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:8}}>
          <Icon name="map" size={16}/><T kind="label">Edit cities</T>
        </View>
        <T raw kind="heading" style={{color:palette.onPhoto,letterSpacing:-.38,fontSize:width<440?20:28,lineHeight:width<440?26:34}}>{route}</T>
      </Pressable>
      <View style={{paddingHorizontal:small?12:16,paddingVertical:small?4:8,gap:small?1:8}}>
        <TravelDates start={form.start} days={form.days} past={edit} onChange={start=>setForm({...form,start})}
          onDays={days=>resize(days)}/>
        <View style={common.rule}/>
        <View style={[common.row,{justifyContent:'space-between',minHeight:49}]}>
          <Rolling value={form.days}><T kind="card">{form.days} {form.days===1?'day':'days'}</T></Rolling>
          <View style={common.row}>
            <IconButton name="minus" label="One day shorter" disabled={form.days<=1}
              onPress={()=>resize(form.days-1)} round/>
            <IconButton name="plus" label="One day longer" disabled={form.days>=30}
              onPress={()=>resize(form.days+1)} round/>
          </View>
        </View>
      </View>
    </Panel>
    {busy.length > 0 && <GroupedList><ListRow icon="calendar" title={busy[0]!.title} onPress={() => open('warnings')}/></GroupedList>}
    {sheet === 'warnings' && <Sheet title={zh ? '出行日期提示' : 'Travel dates'} onClose={close}>
      {busy.map(({title, detail}) => <Callout key={title} title={title} tone="warning">{detail}</Callout>)}
    </Sheet>}
    {!!error && <T style={{color:palette.warning}}>{error}</T>}
    {past && <T style={{color:palette.warning}}>{edit?'This trip starts in the past.':'Choose today or a future arrival date.'}</T>}
    {form.days<minimum && <Button mode="soft" onPress={()=>resize(minimum)}>{zh?'调整为 '+minimum+' 天':'Allow '+minimum+' days'}</Button>}
    {suggestionOrder && sheet === 'order' && <Sheet title={suggestionOrder.fewerLong?'Fewer long connections':'A smoother city order'} onClose={close}>
      <T raw>{suggestionOrder.route.map(id=>t(cities[id].name)).join(' → ')}</T>
      <T kind="small">Based on estimated connections. Check actual services first.</T>
      <Button mode="soft" onPress={()=>{setForm({...form,allocation:undefined,cities:suggestionOrder.cities});close()}}>Use this order</Button>
    </Sheet>}
    <Panel style={{paddingVertical:4,gap:1}}>
      {suggestionOrder && buttons(suggestionOrder.fewerLong?'Fewer long connections':'A smoother city order', 'route', '', () => open('order'))}
      {draft&&form.cities.length>1&&<>
        {buttons('Nights by city','bed',zh ? (form.days - 1) + ' 晚' : (form.days - 1) + (form.days === 2 ? ' night' : ' nights'),()=>open('nights'))}
        <View style={common.rule}/>
      </>}
      {buttons('Make it yours','filters',[people+(zh?' 人':people===1?' traveler':' travelers'),form.budget].map(t).join(' · '),()=>open('personal'))}
      <View style={common.rule}/>
      {buttons('Must-see','heart',pinned,()=>open('pins'))}
    </Panel>
    {pinConflict && <T kind="small" style={{ color: palette.warning }}>Add the city back or deselect its must-see sights.</T>}
    {!!missing.length && <View accessibilityLiveRegion="polite" style={common.stack}>
      <T kind="small" style={{ color: palette.warning }}>Could not fit: {catalog.filter(place => missing.includes(place.id)).map(place => t(place.name)).join(', ')}. Check dates, city and pace or deselect a stop.</T>
      {move&&<Button mode="soft" icon="switch" onPress={()=>setForm(move.plan)}>
        {zh?'保持日期不变 · 从'+cities[move.from].chinese+'移一晚到'+cities[move.to].chinese:
          'Move one night from '+cities[move.from].name+' to '+cities[move.to].name}
      </Button>}
      {!!suggestion && <Button mode="soft" icon="calendar" onPress={() => setForm(withDuration(form,suggestion))}>{'Allow ' + suggestion + ' days'}</Button>}
    </View>}
    {estimate&&<Pressable accessibilityRole="button" accessibilityHint={zh?'查看行程预算':'Preview trip costs'}
      style={[common.wrap,{minHeight:48,justifyContent:'space-between',paddingHorizontal:4}]} onPress={()=>open('personal')}>
      <T raw kind="small">{zh?stops.length+' 处景点 · '+legs+' 次换城':
        stops.length+(stops.length===1?' sight':' sights')+' · '+legs+(legs===1?' intercity leg':' intercity legs')}</T>
      <View style={[common.row,{gap:4}]}><Icon name="wallet" size={16}/>
        <T raw kind="label">{rangeCny(estimate.total)}{estimate.preliminary?(zh?' 小计':' subtotal'):(zh?' 全程':' total')}</T>
        <Icon name="chevron" size={15}/></View>
    </Pressable>}
    <Button style={{alignSelf:'stretch',minHeight:50,borderRadius:22}} icon="calendar" disabled={!canBuild} onPress={()=>onBuild(form,pins)}>
      {edit?'Rebuild itinerary':'Build my itinerary'}
    </Button>
    <T kind="small" style={{textAlign:'center'}}>Editable plan · No bookings or payments</T>
    {sheet==='nights'&&draft&&<StayEditor {...{form,catalog,pins}} change={setForm} onClose={close}/>}
    {sheet==='cities' && <Sheet onClose={close} title="Edit cities" detail="Choose up to 6 cities.">
      <T raw kind="card">{route}</T>
      {form.cities.length > 1 && <>
        <T kind="label">Arrive in</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.arrival === id} onPress={() => chooseEnd(id, true)} />)}</View>
        <T kind="label">Depart from</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.departure === id} onPress={() => chooseEnd(id, false)} />)}</View>
        <View style={common.wrap}><Chip label="Round trip" selected={roundTrip} onPress={() => chooseEnd(roundTrip ? form.cities.filter(id => id !== form.arrival).at(-1)! : form.arrival, false)} /></View>
        <View style={common.rule}/>
      </>}
      <CityChoices isSelected={id=>form.cities.includes(id)} onToggle={toggleCity}
        isDisabled={id=>form.cities.includes(id)?form.cities.length===1:form.cities.length>=maxCities}/>
      <Button style={{alignSelf:'stretch'}} onPress={close}>Done</Button>
    </Sheet>}
    {sheet==='personal' && <Sheet onClose={close} title="Make it yours">
      <View style={common.row}>
        <T kind="card" style={{flex:1}}>Travelers</T>
        <IconButton round name="minus" label="One fewer traveler" disabled={people<=1} onPress={()=>setForm({...form,people:people-1})}/>
        <T raw kind="card">{people}</T>
        <IconButton round name="plus" label="One more traveler" disabled={people>=20} onPress={()=>setForm({...form,people:people+1})}/>
      </View>
      <T kind="label">Pace</T><View style={common.wrap}>{paces.map(pace => <Chip key={pace} label={pace} selected={form.pace === pace} onPress={() => setForm({ ...form, pace })} />)}</View>
      <T kind="label">Budget</T><View style={common.wrap}>{budgets.map(budget => <Chip key={budget} label={budget} selected={form.budget === budget} onPress={() => setForm({ ...form, budget })} />)}</View>

      <T kind="label">Interests</T><View style={common.wrap}>{interests.map(interest => <Chip key={interest} label={interest} selected={form.interests.includes(interest)}
        onPress={() => setForm({ ...form, interests: form.interests.includes(interest) ? form.interests.filter(item => item !== interest) : [...form.interests, interest] })} />)}</View>

      {estimate&&<CostSummary expanded estimate={estimate}/>}
      {!!form.excluded?.length && <>
        <T kind="label">Skipped by request</T>
        <View style={common.wrap}>{catalog.filter(place=>form.excluded?.includes(place.id)).map(place=>
          <Button key={place.id} mode="soft" onPress={()=>setForm({...form,excluded:form.excluded?.filter(id=>id!==place.id)})}>{t(place.name)+' ×'}</Button>)}</View>
      </>}
      <Button style={{alignSelf:'stretch'}} onPress={close}>Done</Button>
    </Sheet>}
    {sheet==='pins' && <Sheet onClose={close} title="Must-see" detail="Tap a sight to include it. Tap again to remove it.">
      {form.cities.length>1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={common.row}>
        {form.cities.map(id=><Chip key={id} selected={firstCity===id} label={cities[id].name} onPress={()=>setFocus(id)}/>)}
      </ScrollView>}
      {!!pins.length && <View style={common.wrap}>{pins.map(id=>
        <Button key={id} mode="soft" onPress={()=>togglePin(id)}>{byName(id)+' ×'}</Button>)}</View>}
      <GroupedList>{catalog.filter(place=>place.city===firstCity && !form.excluded?.includes(place.id))
        .sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id))).map(place=>
        <ListRow title={place.id==='palace' && !zh?'Forbidden City · Palace Museum':place.name} key={place.id} leading={<SightArt place={place}/>}
          subtitle={(favorites.includes(place.id)?'♥ · ':'')+place.minutes+(zh?' 分钟':' min')+(place.reservation?' · '+t('Reserve'):'')}
          onPress={()=>togglePin(place.id)}
          trailing={<Icon name={pins.includes(place.id)?'done':'plus'} color={pins.includes(place.id)?palette.accent:palette.muted}/>}/>
      )}</GroupedList>
      {missing.length>0 && <T kind="small" style={{color:palette.warning}}>Could not fit: {missing.map(byName).join(', ')}</T>}
      <Button style={{alignSelf:'stretch'}} onPress={close}>Done</Button>
    </Sheet>}
  </View>;
}
