import { StayCard } from './StayCard';
import { schedule } from './agent';
import { nextDate, resolvePins, seasonFits } from './planner';
import { AtlasMap } from './AtlasMap';
import { useEffect, useState } from 'react';
import { daySlots, nextStop, tripMoment, tripSummary } from './journey';
import { ActionSheet, GroupedList, ListRow, SegmentedControl } from './ui';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { cities, cityIds, sources, type CityId, type Place } from './catalog';
import { availableStopsForDay, budgets, chinaDate, dailyBudget, formatDate, formatDayTitle, interests, maxCities, minimumTripDays, paces, preferencesError, replacements, setCities, tripRoute, tripTasks, type Day, type Preferences, type TaskStage, type Trip } from './planner';
import { useLanguage, useTranslate } from './language';
import type { TripsStore } from './tripsStore';
import { Button, Chip, common, Icon, IconButton, palette, Panel, Sheet, T, type IconName } from './ui';

export function Planner({ initial, edit, onBuild, catalog, initialPins, favorites }: {
  initial: Preferences; edit: boolean; onBuild: (preferences: Preferences, mustSee: string[]) => void;
  catalog: Place[]; initialPins: string[]; favorites: string[];
}) {
  const [pins, setPins] = useState(initialPins);
  const [editRoute, setEditRoute] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [form, setForm] = useState(initial);
  const t = useTranslate();
  const error = preferencesError(form);
  const today = chinaDate();
  const dateError = preferencesError({ ...form, days: 30 });
  const past = !dateError && form.start < today;
  const pinConflict = pins.some(id => !catalog.some(place => place.id === id && form.cities.includes(place.city)));
  const { missing, suggestion } = resolvePins(form, pinConflict ? [] : pins, catalog);
  const canBuild = !error && !pinConflict && !missing.length && (!past || edit);
  const route = tripRoute(form).map(city => t(cities[city].name)).join(' → ');
  const roundTrip = form.arrival === form.departure;
  const minimum = minimumTripDays(form);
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
  return <View style={{ gap: 12 }}>
    <T kind="title" style={{ fontSize: 28, lineHeight: 33 }}>{edit ? 'Adjust your trip' : 'Plan your trip'}</T>
    <Panel style={{ gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: editRoute }} onPress={() => setEditRoute(!editRoute)} style={[common.row, { minHeight: 44 }]}>
        <Icon name="map" /><T kind="card" style={{ flex: 1 }}>{route}</T>
        <T kind="label">{editRoute ? 'Done' : 'Edit cities'}</T>
      </Pressable>
      {editRoute && <>
      <T kind="card">Where would you like to go?</T>
      <T kind="small">Choose up to 6 cities.</T>
      <View style={[common.wrap, { gap: 6 }]}>{cityIds.map(id => <Chip key={id} label={cities[id].name} selected={form.cities.includes(id)}
        disabled={!form.cities.includes(id) && form.cities.length >= maxCities} style={{ minWidth: 98 }} onPress={() => toggleCity(id)} />)}</View>
      {form.cities.length > 1 && <>
        <T kind="label">Arrive in</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.arrival === id} onPress={() => chooseEnd(id, true)} />)}</View>
        <T kind="label">Depart from</T><View style={common.wrap}>{form.cities.map(id => <Chip key={id} label={cities[id].name} selected={form.departure === id} onPress={() => chooseEnd(id, false)} />)}</View>
        <View style={common.wrap}><Chip label="Round trip" selected={roundTrip} onPress={() => chooseEnd(roundTrip ? form.cities.filter(id => id !== form.arrival).at(-1)! : form.arrival, false)} /></View>
      </>}
      </>}
      <View style={common.rule} />
      <T kind="label">Arrival date (YYYY-MM-DD)</T>
      <View style={common.wrap}>
        <TextInput accessibilityLabel={t('Arrival date')} value={form.start} onChangeText={start => setForm({ ...form, start })}
          placeholder="YYYY-MM-DD" placeholderTextColor={palette.muted} autoCorrect={false} maxLength={10}
          style={[common.input, { flex: 1, minWidth: 130, fontSize: 16 }, (!!dateError || past && !edit) && { borderColor: palette.warning }]} />
        <Button mode="soft" onPress={() => setForm({ ...form, start: today })}>Today</Button>
      </View>
      {!!dateError && <T kind="small" style={{ color: palette.warning }}>{dateError}</T>}
      {past && <T kind="small" style={{ color: palette.warning }}>{edit ? 'This trip starts in the past.' : 'Choose today or a future arrival date.'}</T>}
      <View style={[common.wrap, { justifyContent: 'space-between' }]}>
        <View style={common.row}>
        <IconButton label="One day shorter" name="minus" onPress={() => setForm({ ...form, days: form.days - 1 })} disabled={form.days <= 1} />
        <T kind="card" style={{ minWidth: 59, textAlign: 'center' }}>{form.days} {form.days === 1 ? 'day' : 'days'}</T>
        <IconButton label="One day longer" name="plus" onPress={() => setForm({ ...form, days: form.days + 1 })} disabled={form.days >= 30} />
        </View>
        {!dateError && <T kind="small">Ends {nextDate(form.start, form.days - 1)}</T>}
      </View>
      {!!error && !dateError && <T kind="small" style={{ color: palette.warning }}>{error}</T>}
      {form.days < minimum && <Button mode="soft" onPress={() => setForm({ ...form, days: minimum })}>{'Allow ' + minimum + ' days'}</Button>}
    </Panel>
    <Panel style={{ gap: 10, paddingVertical: 10 }}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded: customize}} style={[common.row, { minHeight: 44 }]} onPress={() => setCustomize(!customize)}>
        <Icon name="filters" />
        <View style={{ flex: 1 }}><T kind="card">Make it yours</T>
          <T kind="small">{form.pace} · {form.budget} · {form.interests.map(t).join(', ')}</T></View>
        <Icon name={customize ? 'minus' : 'plus'} />
      </Pressable>
      {customize && <>
      <T kind="label">Pace</T><View style={common.wrap}>{paces.map(pace => <Chip key={pace} label={pace} selected={form.pace === pace} onPress={() => setForm({ ...form, pace })} />)}</View>
      <T kind="label">Budget</T><View style={common.wrap}>{budgets.map(budget => <Chip key={budget} label={budget} selected={form.budget === budget} onPress={() => setForm({ ...form, budget })} />)}</View>
      <T kind="small">{dailyBudget(form.budget)} per person / day as a planning allowance for lodging, food and local transport. Check actual rates before booking.</T>
      <T kind="label">Interests</T><View style={common.wrap}>{interests.map(interest => <Chip key={interest} label={interest} selected={form.interests.includes(interest)}
        onPress={() => setForm({ ...form, interests: form.interests.includes(interest) ? form.interests.filter(item => item !== interest) : [...form.interests, interest] })} />)}</View>
      </>}
    </Panel>
    {!!form.excluded?.length && <Panel>
      <T kind="label">Skipped by request</T>
      <View style={common.wrap}>{catalog.filter(place => form.excluded?.includes(place.id)).map(place =>
        <Button key={place.id} mode="soft" onPress={() => setForm({...form, excluded: form.excluded?.filter(id => id !== place.id)})}>{t(place.name) + ' ×'}</Button>)}</View>
    </Panel>}
    {(initialPins.length > 0 || pins.length > 0 || catalog.some(place => favorites.includes(place.id) && form.cities.includes(place.city))) &&
      <Panel>
        <T kind="card">Must-see</T>
        <T kind="small">Choose favorites to keep in this plan. Deselect a stop to make it optional.</T>
        <View style={common.wrap}>
          {catalog.filter(place => !form.excluded?.includes(place.id) && (pins.includes(place.id) || initialPins.includes(place.id) || (favorites.includes(place.id) && form.cities.includes(place.city))))
            .map(place => <Chip key={place.id} label={place.name} selected={pins.includes(place.id)}
              onPress={() => setPins(previous => previous.includes(place.id) ? previous.filter(id => id !== place.id) : [...previous, place.id])} />)}
        </View>
      </Panel>}
    {pinConflict && <T kind="small" style={{ color: palette.warning }}>Add the city back or deselect its must-see sights.</T>}
    {!!missing.length && <View accessibilityLiveRegion="polite" style={common.stack}>
      <T kind="small" style={{ color: palette.warning }}>Could not fit: {catalog.filter(place => missing.includes(place.id)).map(place => t(place.name)).join(', ')}. Check dates, city and pace or deselect a stop.</T>
      {!!suggestion && <Button mode="soft" icon="calendar" onPress={() => setForm({ ...form, days: suggestion })}>{'Allow ' + suggestion + ' days'}</Button>}
    </View>}
    <Button style={{ alignSelf: 'stretch', minHeight: 48 }} icon="spark" disabled={!canBuild} onPress={() => onBuild(form, pins)}>{edit ? 'Rebuild itinerary' : 'Build my itinerary'}</Button>
    <T kind="small" style={{ textAlign: 'center' }}>Editable plan · No bookings or payments</T>
  </View>;
}

const dayInfo: Record<Day['kind'], { label: string; icon: IconName }> = {
  arrival: { label: 'Arrival', icon: 'plane' }, explore: { label: 'Explore', icon: 'walk' },
  rail: { label: 'Intercity travel', icon: 'train' }, departure: { label: 'Departure', icon: 'plane' },
};
function dayNote(day: Day): string | undefined {
  if (day.kind === 'arrival') return cities[day.city].airport;
  if (day.kind === 'departure') return 'Confirm your departure terminal or station and leave time for check-in. Visit the suggested stop only if your departure time allows.';
  if (day.kind === 'rail') return 'Use the station on your ticket and carry your original passport. Leave a buffer for getting to the station, security and boarding.';
}

type DayEditProps = {
  onAddStop: (day: number) => void; onAddNote: (day: number) => void; onRemoveNote: (day: number, id: string) => void;
};

export function DayCard({ trip, index, catalog, onPlace, onSwap, openUrl, compact, onAddStop, onAddNote, onRemoveNote }: {
  trip: Trip; index: number; catalog: Place[]; compact: boolean;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; openUrl: (url: string) => void;
} & DayEditProps) {
  const day = trip.days[index];
  if (!day) return null;
  const note = dayNote(day);
  const suggested = day.agent ? schedule(day, catalog, day.agent.hour) : [];
  const warning = (place: Place) => place.closure === new Date(day.date + 'T00:00:00Z').getUTCDay();
  return <Panel>
    {day.rail && <View style={{ borderRadius: 9, backgroundColor: palette.pale, padding: 11, gap: 4 }}>
      <T kind="label">{cities[day.rail.from].name} → {cities[day.rail.to].name}</T>
      {day.rail.compareFlights ? <T kind="small">Compare flights and rail connections for this leg.</T> :
        <T kind="small">Possible stations · {day.rail.leaving} → {day.rail.arriving}</T>}
      {day.kind === 'departure' && <T style={{color: palette.warning}}>Your return transfer and departure fall on the same day. Check the connection before booking.</T>}
      <T kind="small">Rail estimate {day.rail.estimate}. Confirm the actual route and times on your ticket.</T>
      <Button mode="plain" icon="external" onPress={() => openUrl(sources.train)}>Open 12306 in English</Button>
    </View>}
    {!!note && <T kind="small">{note}</T>}
    {!!day.agent?.note && day.agent.original.join() === day.stops.join() && <T raw selectable>{day.agent.note}</T>}
    {daySlots(day, catalog).map(({ place, slot, buffer }, i) =>
      <View key={place.id} style={[common.row, { alignItems: 'center', borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 9 }]}>
        <Icon name="pin" size={16} /><Pressable accessibilityRole="button" onPress={() => onPlace(place)} style={{ flex: 1, minHeight: 42, justifyContent: 'center' }}>
          {!!buffer && <T kind="small">Allow 25 min between stops · estimate</T>}
          <T kind="label">{suggested[i]?.when ?? slot} · {place.minutes} min</T>
          <T kind="card" style={{ fontSize: 14 }}>{place.name}</T><T kind="small">{place.zone} · {place.price}</T>
          {trip.mustSee?.includes(place.id) && <T kind="label">Must-see</T>}
          {!seasonFits(place, day.date) ? <T kind="small" style={{color: palette.warning}}>Outside the winter season. Choose another sight.</T> :
            warning(place) && <T kind="small" style={{ color: palette.orange }}>Usually closed on this weekday. Check opening hours before visiting.</T>}
          {place.zone === 'Dali' && <T kind="small" style={{color: palette.warning}}>In Dali. Arrange transport separately from Lijiang.</T>}
        </Pressable>
        <Button mode="soft" onPress={() => onSwap(index, place.id)}>{compact ? 'Swap' : 'Swap stop'}</Button>
      </View>,
    )}
    {day.stops.length === 0 && <T kind="small">{day.rail ? 'Keep arrival flexible after the train.' : 'Leave this day flexible for rest, meals and neighbourhood walks.'}</T>}
    {day.custom?.map(item => <View key={item.id} style={[common.row, { borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 9 }]}>
      <View style={{ flex: 1 }}>
        <T raw kind="card">{item.title}</T>
        {!!item.note && <T raw kind="small" selectable>{item.note}</T>}
      </View>
      <IconButton name="close" label="Remove note" onPress={() => onRemoveNote(index, item.id)} />
    </View>)}
    <View style={common.wrap}>
      <Button mode="soft" icon="plus" onPress={() => onAddStop(index)}>Add stop</Button>
      <Button mode="outline" icon="plus" onPress={() => onAddNote(index)}>Add note</Button>
    </View>
    {day.stops.length > 0 && <T kind="small">Suggested timing only. Check opening hours and your tickets.</T>}
  </Panel>;
}

function useChinaDate() {
  const [date, setDate] = useState(() => chinaDate());
  useEffect(() => {
    const timer = setInterval(() => setDate(chinaDate()), 30000);
    return () => clearInterval(timer);
  }, []);
  return date;
}
const stages: [TaskStage, string][] = [
  ['30d', '30+ days before'], ['7d', '7 days before'], ['before_flight', 'Before boarding'], ['arrival', 'On arrival'],
];

export type TripTab = 'itinerary' | 'map' | 'checklist' | 'today';
import {Forecast} from './LiveTools';
import {amap,destination} from './visit';
import {directions} from './services';
export function TripViews({ applyWeather,trip, store, onSelectTrip, onDeleteTrip, catalog, tab, onTab, onStay, onShowAddress, onEdit, onPlan, onPlace, onSwap, onToggle, onPhrases, openUrl, compact, onShare, onHelp, onCity, onRegion, onFavorites, onVisit, onRescue, onShow, onCopy, onTransfer, ...dayEdit }: {
  applyWeather:(trip:Trip)=>void;
  onTransfer: () => void;
  trip: Trip | undefined; catalog: Place[]; tab: TripTab; compact: boolean;
  onVisit: (id: string) => void; onRescue: (hotel?: string) => void;
  onShow: (english: string, chinese: string) => void; onCopy: (value: string) => void;
  onCity: (name: string) => void; onRegion: (id: string) => void; onFavorites: () => void;
  store: TripsStore; onSelectTrip: (id: string) => void; onDeleteTrip: () => void;
  onStay: (city: CityId, address: string) => void; onShowAddress: (address: string) => void;
  onTab: (tab: TripTab) => void; onEdit: () => void; onPlan: () => void;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; onToggle: (id: string) => void;
  onPhrases: () => void; openUrl: (url: string) => void;
  onShare?: () => void; onHelp?: () => void;
} & DayEditProps) {
  const [selected, setSelected] = useState<number>();
  const language = useLanguage();
  const [menu, setMenu] = useState(false);
  const translate = useTranslate();
  const [expanded, setExpanded] = useState(-1);
  const [selectedStage, setStage] = useState<TaskStage | null>();
  const [selectedTask, setTask] = useState<string>();
  const [showArrival, setShowArrival] = useState(false);
  const date = useChinaDate();
  if (!trip) return <View style={common.section}>
    <T kind="title">My trip</T>
    <Panel>
      <T kind="card">Start with a destination</T>
      <T>Build an itinerary to see your days, preparation checklist and offline guide.</T>
      <Button icon="calendar" onPress={onPlan}>Plan a trip</Button>
      <View style={common.wrap}>
        <Button icon="heart" mode="plain" onPress={onFavorites}>Favorites</Button>
        <Button icon="share" mode="plain" onPress={onTransfer}>Transfer itinerary</Button>
      </View>
    </Panel>
  </View>;
  const tasks = tripTasks(trip, catalog, language);
  const done = tasks.filter(task => trip.checked.includes(task.id)).length;
  const { index: current, phase } = tripMoment(trip, date);
  const index = Math.min(selected ?? current, trip.days.length - 1);
  const day = trip.days[index]!;
  const stop = nextStop(trip, day, catalog);
  const stay = trip.stays?.[day.city] ?? '';
  const route = tripRoute(trip.preferences).map(city => cities[city].name).join(' → ');
  const tabs: Record<TripTab, string> = { itinerary: 'Itinerary', map: 'Trip map', checklist: 'Prepare', today: 'Today' };
  const pending = stages.flatMap(([key]) => tasks.filter(task => task.stage === key)).find(task => !trip.checked.includes(task.id));
  const stage = selectedStage === undefined ? pending?.stage ?? '30d' : selectedStage;
  const activeDay = expanded;
  const active = phase === 'travel' && index === current;
  return <View style={common.section}>
    <View style={[common.row, { justifyContent: 'space-between' }]}>
      <T kind="heading" style={{ flex: 1 }}>{route}</T>
      <IconButton name="heart" label="Favorites" onPress={onFavorites} />
      <IconButton name="filters" label="Trip options" onPress={() => setMenu(true)} />
    </View>
    {menu && <ActionSheet title="Trip options" onClose={() => setMenu(false)} actions={[
      { label: 'New trip', icon: 'plus', onPress: onPlan },
      { label: 'Edit trip preferences', icon: 'calendar', onPress: onEdit },
      { label: 'Copy itinerary summary', icon: 'copy', onPress: () => onCopy(tripSummary(trip, catalog, language)) },
      { label: 'Transfer itinerary', icon: 'share', onPress: onTransfer },
      ...(onShare ? [{ label: 'Share this itinerary', onPress: onShare }] : []),
      ...(onHelp ? [{ label: 'Request tailored help', onPress: onHelp }] : []),
      { label: 'Delete trip', onPress: onDeleteTrip },
    ]} />}
    {store.items.length > 1 && <ScrollView horizontal contentContainerStyle={{ gap: 7 }}>
      {store.items.map(item => <Chip key={item.id} label={item.name} selected={item.id === store.activeId} onPress={() => onSelectTrip(item.id)} />)}
    </ScrollView>}
    <T kind="small">{trip.preferences.start} → {trip.days.at(-1)!.date} · {trip.days.length} {trip.days.length === 1 ? 'day' : 'days'} · {trip.preferences.pace}</T>
    <SegmentedControl options={Object.values(tabs)} value={tabs[tab]} onChange={label => {
      setSelected(undefined);
      onTab((Object.keys(tabs) as TripTab[]).find(key => tabs[key] === label)!);
    }} />
    {tab === 'itinerary' && <>
      {phase !== 'past' && <GroupedList>
        <ListRow icon={phase === 'travel' ? 'pin' : 'checklist'} title={phase === 'travel' ? 'Open today' : 'China Ready'}
          subtitle={phase === 'travel' ? cities[trip.days[current]!.city].name : pending?.label ?? 'Preparation complete'}
          value={phase === 'before' ? done + '/' + tasks.length : undefined}
          onPress={() => { setSelected(undefined); onTab(phase === 'travel' ? 'today' : 'checklist'); }} />
      </GroupedList>}
      {trip.days.map((item, position) => <View key={item.date} style={common.stack}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: position === activeDay }}
          onPress={() => setExpanded(position === activeDay ? -1 : position)}
          style={[common.row, { backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1, borderRadius: 12, padding: 14 }]}>
          <View style={{ flex: 1, gap: 4 }}>
            <T raw kind="label">{formatDayTitle(position, item.date, language)}</T>
            <T kind="card">{item.rail ? translate(cities[item.rail.from].name) + ' → ' : ''}{cities[item.city].name} · {dayInfo[item.kind].label}</T>
            {item.rail && <T kind="small" style={item.kind === 'departure' ? {color: palette.warning} : undefined}>{item.rail.estimate}{item.kind === 'departure' ? ' · Check your connection' : ''}</T>}
            {position !== activeDay && <T kind="small" numberOfLines={2}>{item.stops.map(id => catalog.find(place => place.id === id)?.name).join(' · ') || item.custom?.[0]?.title || (item.rail ? 'Travel day' : 'Flexible time')}</T>}
          </View>
          <Icon name={position === activeDay ? 'minus' : 'plus'} />
        </Pressable>
        {position === activeDay && <DayCard index={position} {...{ trip, catalog, onPlace, onSwap, openUrl, compact }} {...dayEdit} />}
      </View>)}
    </>}
    {tab === 'map' && <>
      <AtlasMap {...{ compact, trip, onRegion, onCity }} />
      <T kind="small">City sequence only. Not street navigation or a confirmed train route.</T>
      {trip.days.map((day, dayIndex) => <Panel key={day.date}>
        <T kind="card">{formatDayTitle(dayIndex, day.date, language)} · {cities[day.city].name}</T>
        {day.stops.map(id => {
          const stop = catalog.find(place => place.id === id);
          return stop && <Button key={id} mode="plain" icon="pin" onPress={() => onPlace(stop)}>{stop.name}</Button>;
        })}
      </Panel>)}
    </>}
    {tab === 'checklist' && <View style={common.stack}>
      <T kind="heading">China Ready</T>
      <T kind="small">{done} of {tasks.length} tasks complete</T>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: tasks.length, now: done }} style={{ height: 7, borderRadius: 10, backgroundColor: palette.tint }}>
        <View style={{ width: (100 * done / tasks.length) + '%', height: 7, borderRadius: 10, backgroundColor: palette.green }} />
      </View>
      {stages.map(([key, title]) => {
        const group = tasks.filter(task => task.stage === key);
        const count = group.filter(task => trip.checked.includes(task.id)).length;
        return <View key={key} style={common.stack}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: key === stage }} onPress={() => { setStage(key === stage ? null : key); setTask(undefined); }}
            style={[common.row, { minHeight: 48 }]}>
            <Icon name={count === group.length ? 'check' : key === stage ? 'minus' : 'plus'} />
            <T kind="card" style={{ flex: 1 }}>{title}</T>
            <T kind="small">{count}/{group.length}</T>
          </Pressable>
          {key === stage && group.map(task => {
            const checked = trip.checked.includes(task.id);
            const visible = task.id === (selectedTask ?? group.find(item => !trip.checked.includes(item.id))?.id);
            return <Panel key={task.id}>
              <View style={common.row}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={language === 'zh' ? '完成：' + translate(task.label) : 'Complete: ' + task.label}
                  accessibilityState={{ checked }} aria-checked={checked} onPress={() => { setTask(undefined); setStage(count + 1 === group.length && !checked ? undefined : key); onToggle(task.id); }}
                  style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ borderWidth: 1, borderColor: palette.green, borderRadius: 7, width: 24, height: 24, backgroundColor: checked ? palette.green : palette.paper, alignItems: 'center', justifyContent: 'center' }}>
                    {checked && <Icon name="check" color="#fff" size={16} />}
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: visible }} onPress={() => setTask(visible ? '' : task.id)}
                  style={[common.row, { flex: 1, minHeight: 44 }]}>
                  <T kind="card" style={{ flex: 1 }}>{task.label}</T><Icon name={visible ? 'minus' : 'plus'} size={15} />
                </Pressable>
              </View>
              {visible && <>
                <T>{task.detail}</T>
                {task.url && <Button mode="plain" icon="external" onPress={() => openUrl(task.url!)}>{task.link ?? 'Open guide'}</Button>}
                {task.id.startsWith('hotel-') && <Button mode="soft" icon="bed" onPress={() => {
                  setSelected(trip.days.findIndex(item => 'hotel-' + item.city === task.id)); onTab('today');
                }}>Hotel address</Button>}
              </>}
            </Panel>;
          })}
        </View>;
      })}
    </View>}
    {tab === 'today' && <View style={common.stack}>
      <View style={[common.row, { justifyContent: 'space-between' }]}>
        <IconButton name="left" label="Previous day" disabled={index === 0} onPress={() => setSelected(index - 1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T kind="label">{active ? 'Today' : phase === 'past' ? 'Trip recap' : 'Day preview'} · {cities[day.city].name}</T>
          <T raw kind="card">{formatDate(day.date, true, language)}</T>
        </View>
        <IconButton name="right" label="Next day" disabled={index >= trip.days.length - 1} onPress={() => setSelected(index + 1)} />
      </View>
      {index === 0 && phase !== 'past' && <Panel>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showArrival }} onPress={() => setShowArrival(!showArrival)} style={[common.row, { minHeight: 44 }]}>
          <Icon name="plane" /><T kind="card" style={{ flex: 1 }}>First hour in China</T><Icon name={showArrival ? 'minus' : 'plus'} />
        </Pressable>
        {showArrival && <>
          <T>1 · Test mobile data and keep your booking open offline.</T>
          <T>2 · Check your payment method and a backup before leaving.</T>
          <T>3 · Confirm your pickup point and show your hotel address.</T>
          <T kind="small">{cities[day.city].airport}</T>
        </>}
      </Panel>}
      <View style={common.wrap}>
        <Button mode="soft" icon="help" onPress={() => onRescue(stay)}>Travel help</Button>
        <Button mode="plain" icon="translate" onPress={onPhrases}>Translation</Button>
      </View>
      <Forecast key={day.date} {...{trip,index,catalog}} apply={applyWeather}/>
      <StayCard key={day.city} value={stay} save={value => onStay(day.city, value)} show={onShowAddress} />
      {stop && day.date >= date && <Panel>
        <T kind="label">{active ? 'Next stop' : 'First planned stop'}</T>
        <T kind="heading">{stop.name}</T>
        <T raw selectable>{stop.address}</T>
        {stop.reservation && <T kind="small">Check your reservation before leaving.</T>}
        <Button icon="translate" onPress={() => onShow(stop.name, stop.address)}>Show destination</Button>
        <View style={common.wrap}>
          <Button mode="soft" icon="map" onPress={()=>openUrl(amap(destination(stop.id,stop.address)))}>Amap (高德)</Button>
          <Button mode="plain" onPress={()=>openUrl(directions(destination(stop.id,stop.address),'transit'))}>Transit directions</Button>
        </View>
        {active && <Button mode="plain" icon="check" onPress={() => onVisit(stop.id)}>Mark visited</Button>}
      </Panel>}
      {active && !!day.stops.length && day.stops.every(id => trip.visited?.includes(id)) && <T kind="label">All planned stops visited</T>}
      {active && day.stops.some(id => trip.visited?.includes(id)) &&
        <Button mode="plain" onPress={() => onVisit(trip.visited!.filter(id => day.stops.includes(id)).at(-1)!)}>Undo last visit</Button>}
      <DayCard {...{ trip, index, catalog, onPlace, onSwap, openUrl, compact }} {...dayEdit} />
    </View>}
  </View>;
}

export function AddStopSheet({ trip, dayIndex, catalog, onClose, onAdd }: {
  trip: Trip; dayIndex: number; catalog: Place[]; onClose: () => void; onAdd: (id: string) => void;
}) {
  const options = availableStopsForDay(trip, dayIndex, catalog);
  return <Sheet title="Add stop" onClose={onClose}>
    {!options.length && <T>All available stops in this city are already in your trip.</T>}
    {options.map(place => <Panel key={place.id}>
      <T kind="card">{place.name}</T>
      <T kind="small">{place.zone} · {place.price}</T>
      {place.closed && <T kind="small" style={{ color: palette.orange }}>{seasonFits(place, trip.days[dayIndex]!.date) ? 'Usually closed on this weekday. Check opening hours before visiting.' : 'Outside the winter season. Choose another sight.'}</T>}
      {!place.closed && !place.fits && <T kind="small">Not enough time or outside this area. Try swapping a stop.</T>}
      {!place.closed && place.fits && <Button mode="soft" icon="plus" onPress={() => onAdd(place.id)}>Add to day</Button>}
    </Panel>)}
  </Sheet>;
}

export function AddNoteSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string, note: string) => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const t = useTranslate();
  return <Sheet title="Add note" onClose={onClose}>
    <T kind="label">Title</T>
    <TextInput value={title} onChangeText={setTitle} accessibilityLabel={t('Title')} maxLength={100} style={common.input} />
    <T kind="label">Note (optional)</T>
    <TextInput value={note} onChangeText={setNote} accessibilityLabel={t('Note (optional)')} maxLength={500} multiline
      style={[common.input, { minHeight: 84, paddingVertical: 9 }]} />
    <Button icon="check" disabled={!title.trim()} onPress={() => onAdd(title, note)}>Save note</Button>
  </Sheet>;
}

export function SwapSheet({ trip, dayIndex, stopId, catalog, onClose, onChange, onMove }: {
  trip: Trip; dayIndex: number; stopId: string; catalog: Place[];
  onClose: () => void; onChange: (replacement?: string) => void; onMove: (offset: -1 | 1) => void;
}) {
  const options = replacements(trip, dayIndex, stopId, catalog);
  const day = trip.days[dayIndex];
  const position = day?.stops.indexOf(stopId) ?? -1;
  return <Sheet title="Edit this stop" detail="Reorder the day or pick an alternative that fits." onClose={onClose}>
    {day && day.stops.length > 1 && <View style={common.wrap}>
      <Button mode="outline" disabled={position <= 0} onPress={() => onMove(-1)}>Move earlier</Button>
      <Button mode="outline" disabled={position >= day.stops.length - 1} onPress={() => onMove(1)}>Move later</Button>
    </View>}
    {options.length === 0 && <T>No unused stops fit this day. You can leave time free or adjust your trip.</T>}
    {options.map(place => <Panel key={place.id}><T kind="card">{place.name}</T>
      <T kind="small">{place.zone} · {place.price} · {place.minutes} minutes</T>
      <Button mode="soft" icon="check" onPress={() => onChange(place.id)}>{'Choose ' + place.name}</Button></Panel>)}
    <Button mode="outline" onPress={() => onChange()}>Leave this time free</Button>
  </Sheet>;
}
