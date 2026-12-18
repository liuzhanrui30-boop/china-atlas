import { useMemo, useState } from 'react';
import { ToolGlyph } from './TravelArt';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { cityPhotos } from './cityPhotos';
import { easierOrder } from './routeOptions';
import { TravelDates } from './TravelDates';
import { cities, cityIds, type CityId, type Place } from './catalog';
import { budgets, buildTrip, chinaDate, dailyBudget, interests, maxCities, minimumTripDays, paces, preferencesError, resolvePins, setCities, tripRoute, type Preferences } from './planner';
import { useLanguage, useTranslate } from './language';
import { Button, Chip, common, GroupedList, Icon, IconButton, ListRow, palette, Panel, PhotoShade, Sheet, T, type IconName } from './ui';
import { SightArt } from './SightArt';

export function Planner({ onBack, initial, edit, onBuild, catalog, initialPins, favorites }: {
  onBack:()=>void; initial: Preferences; edit: boolean; onBuild: (preferences: Preferences, mustSee: string[]) => void;
  catalog: Place[]; initialPins: string[]; favorites: string[];
}) {
  const [pins, setPins] = useState(initialPins);
  const [sheet, open] = useState<'cities'|'personal'|'pins'>();
  const [focus, setFocus] = useState<CityId>();
  const zh = useLanguage()==='zh';
  const {width,height} = useWindowDimensions();
  const small = width<360 || height<710;
  const close = ()=>open(undefined);

  const [form, setForm] = useState(initial);
  const t = useTranslate();
  const error = preferencesError(form);
  const today = chinaDate();
  const past = form.start < today;
  const people=form.people??1;
  const pinConflict = pins.some(id => !catalog.some(place => place.id === id && form.cities.includes(place.city)));
  const { missing, suggestion } = resolvePins(form, pinConflict ? [] : pins, catalog);
  const canBuild = !error && !pinConflict && !missing.length && (!past || edit);
  const route = tripRoute(form).map(city => t(cities[city].name)).join(' → ');
  const roundTrip = form.arrival === form.departure;
  const minimum = minimumTripDays(form);
  const suggestionOrder = useMemo(()=>easierOrder(form),[form]);
  const firstCity = focus && form.cities.includes(focus)?focus:form.arrival;
  const byName = (id:string)=>t(catalog.find(place=>place.id===id)?.name??id);
  const pinned = pins.map(byName).join(' · ');
  const ready = canBuild ? buildTrip(form,catalog,pins) : undefined;
  const stops = ready?.days.flatMap(day=>day.stops)??[];
  const togglePin = (id:string)=>setPins(items=>items.includes(id)?items.filter(k=>k!==id):[...items,id]);
  const buttons = (label:string, icon:IconName, text:string, action:()=>void)=>
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={action}
      style={({pressed})=>[common.row,{minHeight:56,paddingVertical:9},pressed && {opacity:.65}]}>
      <ToolGlyph tone={icon==='heart'?'rose':'indigo'} icon={icon} size={34}/>
      <View style={{flex:1,gap:3}}>
        <T kind="card">{label}</T>
        <T raw kind="small" numberOfLines={2}>{text}</T>
      </View>
      <Icon name="chevron" size={17} color={palette.muted}/>
    </Pressable>;
  const toggleCity = (city: CityId) => {
    const selected = form.cities.includes(city) ? form.cities.filter(id => id !== city) : [...form.cities, city];
    if (selected.length) setForm(setCities(form, selected));
  };
  const chooseEnd = (city: CityId, arrival: boolean) => {
    setForm(previous => {
      if (!arrival) return { ...previous, departure: city };
      return { ...previous, arrival: city, departure: previous.arrival === previous.departure ? city : previous.departure };
    });
  };
  return <View style={{gap:small?9:14}}>
    <View style={[common.row,{marginBottom:2}]}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <T kind="title" style={{fontSize:width<370?23:28,lineHeight:34,flex:1}}>{edit?'Adjust your trip':'Plan your trip'}</T>
    </View>
    <Panel style={{padding:0,overflow:'hidden',gap:0}}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Edit cities')} onPress={()=>open('cities')}
        style={({pressed})=>[{minHeight:width>650?184:small?95:127,justifyContent:'flex-end',padding:small?11:17,gap:small?8:16,backgroundColor:palette.forest},pressed&&{opacity:.85}]}>
        <Image source={cityPhotos[form.arrival]} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
        <PhotoShade strong id="planner"/>
        <View style={{alignSelf:'flex-start',backgroundColor:palette.paper,borderRadius:20,paddingVertical:7,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:6}}>
          <Icon name="map" size={16}/><T kind="label">Edit cities</T>
        </View>
        <T raw kind="heading" style={{color:palette.paper,letterSpacing:-.38,fontSize:width<440?20:26,lineHeight:width<440?26:34}}>{route}</T>
      </Pressable>
      <View style={{paddingHorizontal:small?12:16,paddingVertical:small?4:9,gap:small?1:6}}>
        <TravelDates start={form.start} days={form.days} past={edit} onChange={start=>setForm({...form,start})}
          onDays={days=>setForm({...form,days})}/>
        <View style={common.rule}/>
        <View style={[common.row,{justifyContent:'space-between',minHeight:49}]}>
          <T kind="card" style={{flexShrink:1}}>{form.days} {form.days===1?'day':'days'}</T>
          <View style={common.row}>
            <IconButton name="minus" label="One day shorter" disabled={form.days<=1}
              onPress={()=>setForm({...form,days:form.days-1})} round/>
            <IconButton name="plus" label="One day longer" disabled={form.days>=30}
              onPress={()=>setForm({...form,days:form.days+1})} round/>
          </View>
        </View>
      </View>
    </Panel>
    {!!error && <T style={{color:palette.warning}}>{error}</T>}
    {past && <T style={{color:palette.warning}}>{edit?'This trip starts in the past.':'Choose today or a future arrival date.'}</T>}
    {form.days<minimum && <Button mode="soft" onPress={()=>setForm({...form,days:minimum})}>{zh?'调整为 '+minimum+' 天':'Allow '+minimum+' days'}</Button>}
    {suggestionOrder && <Panel style={{gap:8}}>
      <T kind="label">{suggestionOrder.fewerLong?'Fewer long connections':'A smoother city order'}</T>
      <T raw>{suggestionOrder.route.map(id=>t(cities[id].name)).join(' → ')}</T>
      <T kind="small">Based on estimated connections. Check actual services first.</T>
      <Button mode="soft" onPress={()=>setForm({...form,cities:suggestionOrder.cities})}>Use this order</Button>
    </Panel>}
    <Panel style={{paddingVertical:5,gap:1}}>
      {buttons('Make it yours','filters',[people+(zh?' 人':people===1?' traveler':' travelers'),form.pace,form.budget,...form.interests].map(t).join(' · '),()=>open('personal'))}
      <View style={common.rule}/>
      {buttons('Must-see','heart',pinned || t('Pick sights to keep in your itinerary'),()=>open('pins'))}
    </Panel>
    {pinConflict && <T kind="small" style={{ color: palette.warning }}>Add the city back or deselect its must-see sights.</T>}
    {!!missing.length && <View accessibilityLiveRegion="polite" style={common.stack}>
      <T kind="small" style={{ color: palette.warning }}>Could not fit: {catalog.filter(place => missing.includes(place.id)).map(place => t(place.name)).join(', ')}. Check dates, city and pace or deselect a stop.</T>
      {!!suggestion && <Button mode="soft" icon="calendar" onPress={() => setForm({ ...form, days: suggestion })}>{'Allow ' + suggestion + ' days'}</Button>}
    </View>}
    {ready && <View style={[common.wrap,{justifyContent:'space-between',paddingHorizontal:5}]}>
      <T raw kind="small">{zh?stops.length+' 处景点 · '+ready.days.filter(day=>day.rail).length+' 次换城':
        stops.length+' sights · '+ready.days.filter(day=>day.rail).length+' intercity legs'}</T>
      <Pressable accessibilityRole="button" style={common.row} hitSlop={10} onPress={()=>open('personal')}>
        <T raw kind="label">{dailyBudget(form.budget)}{zh?' / 人天':' / person / day'}</T>
      </Pressable>
    </View>}
    <Button style={{alignSelf:'stretch',minHeight:50,borderRadius:25}} icon="calendar" disabled={!canBuild} onPress={()=>onBuild(form,pins)}>
      {edit?'Rebuild itinerary':'Build my itinerary'}
    </Button>
    <T kind="small" style={{textAlign:'center'}}>Editable plan · No bookings or payments</T>
    {sheet==='cities' && <Sheet onClose={close} title="Edit cities" detail="Choose up to 6 cities.">
      <T raw kind="card">{route}</T>
      <View style={common.wrap}>
        {cityIds.map(id=>{
          const selected = form.cities.includes(id);
          return <Chip key={id} label={cities[id].name} selected={selected} onPress={()=>toggleCity(id)}
            disabled={selected?form.cities.length===1:form.cities.length>=maxCities}/>;
        })}
      </View>
      {form.cities.length > 1 && <>
        <T kind="label">Arrive in</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.arrival === id} onPress={() => chooseEnd(id, true)} />)}</View>
        <T kind="label">Depart from</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.departure === id} onPress={() => chooseEnd(id, false)} />)}</View>
        <View style={common.wrap}><Chip label="Round trip" selected={roundTrip} onPress={() => chooseEnd(roundTrip ? form.cities.filter(id => id !== form.arrival).at(-1)! : form.arrival, false)} /></View>
      </>}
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
      <T kind="small">{dailyBudget(form.budget)} per person / day as a planning allowance for lodging, food and local transport. Check actual rates before booking.</T>
      <T kind="label">Interests</T><View style={common.wrap}>{interests.map(interest => <Chip key={interest} label={interest} selected={form.interests.includes(interest)}
        onPress={() => setForm({ ...form, interests: form.interests.includes(interest) ? form.interests.filter(item => item !== interest) : [...form.interests, interest] })} />)}</View>

      <Panel>
        <T kind="label">Estimated local spending</T>
        <T raw kind="heading">{dailyBudget(form.budget,form.days,people)}</T>
        <T raw kind="small">{zh?people+' 人 · '+form.days+' 天 · 不含机票、城际交通、门票和购物。':people+(people===1?' traveler · ':' travelers · ')+form.days+(form.days===1?' day':' days')+' · Excludes flights, intercity travel, admission and shopping.'}</T>
      </Panel>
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
          trailing={<Icon name={pins.includes(place.id)?'done':'plus'} color={pins.includes(place.id)?palette.green:palette.muted}/>}/>
      )}</GroupedList>
      {missing.length>0 && <T kind="small" style={{color:palette.warning}}>Could not fit: {missing.map(byName).join(', ')}</T>}
      <Button style={{alignSelf:'stretch'}} onPress={close}>Done</Button>
    </Sheet>}
  </View>;
}
