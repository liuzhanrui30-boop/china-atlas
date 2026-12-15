import { useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import { cities, cityIds, places, type Place } from './catalog';
import { sightPhoto } from './sightPhotos';
import { cityPhotos } from './cityPhotos';
import { routeSummary } from './compare';
import { useTranslate } from './language';
import { chinaDate, preferencesError, routeCategories, templatePreferences, templates, type RouteTemplate } from './planner';
import { Button, Chip, common, Icon, palette, radius, Sheet, spacing, T } from './ui';

type SelectRoute = (template: RouteTemplate, start?: string) => void;

function routeCover(template: RouteTemplate) {
  const place = places.find(item => item.id === template.cover);
  return (place && sightPhoto(place)) ?? cityPhotos[template.cities[0]!];
}

export function RouteCard({ template, onSelect, width }: {
  template: RouteTemplate; onSelect: (template: RouteTemplate) => void; width: number | '100%' | '48%';
}) {
  return <Pressable accessibilityRole="button" onPress={() => onSelect(template)}
    style={({ pressed }) => ({ width, minHeight: 164, padding: spacing.sm, gap: spacing.xs, borderWidth: 1,
      borderColor: palette.line, backgroundColor: palette.paper, borderRadius: radius.card, opacity: pressed ? .76 : 1 })}>
    <Image source={routeCover(template)} style={{ width: '100%', height: 116, borderRadius: radius.image }} />
    <View style={[common.row, { justifyContent: 'space-between' }]}>
      <View style={common.iconTile}><Icon name={template.icon} /></View>
      <T kind="label" style={common.badge}>{template.days} days</T>
    </View>
    <T kind="card">{template.name}</T>
    <T kind="small">{template.description}</T>
    <View style={[common.row, { justifyContent: 'space-between', marginTop: 'auto' }]}>
      <T kind="label">{template.roundTrip ? 'Round trip' : template.category}</T><Icon name="chevron" size={16} />
    </View>
  </Pressable>;
}

function Comparison({ pair, catalog, onClose, onSelect, start, setStart }: {
  start: string; setStart: (date: string) => void;
  pair: RouteTemplate[]; catalog: Place[]; onClose: () => void; onSelect: SelectRoute;
}) {
  const translate = useTranslate();
  const [details, setDetails] = useState(false);
  const error = preferencesError({ ...templatePreferences(pair[0]!), start }) ||
    (start < chinaDate() ? 'Choose today or a future arrival date.' : undefined);
  const summaries = error ? [] : pair.map(item => routeSummary(item, catalog, start));
  const rows = [
    ['Trip length', 'days'], ['Travel pace', 'pace'], ['Intercity legs', 'transfers'],
    ['Long or uncertain legs', 'longTransfers'], ['Full sightseeing days', 'fullDays'],
    ['Visits to reserve', 'reservations'], ['Sightseeing hours', 'hours'],
  ] as const;
  return <Sheet title="Compare routes" onClose={onClose}>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {pair.map((item, index) => <View key={item.name} style={{ flex: 1, gap: 6 }}>
        <Image source={routeCover(item)} style={{ width: '100%', height: 86, borderRadius: radius.image }} />
        <T kind="card">{index ? 'B · ' : 'A · '}{item.name}</T>
        <T raw kind="small">{summaries[index]?.route.map(id => translate(cities[id].name)).join(' → ')}</T>
      </View>)}
    </View>
    <View style={common.wrap}>
      <T kind="label">Arrival date (YYYY-MM-DD)</T>
      <TextInput accessibilityLabel={translate('Arrival date')} value={start} onChangeText={setStart}
        autoCorrect={false} maxLength={10} style={[common.input, { width: 145 }]} />
    </View>
    {error ? <T style={{ color: palette.warning }}>{error}</T> : <>
    {summaries[0]!.longTransfers !== summaries[1]!.longTransfers && <View style={{ backgroundColor: palette.tint, padding: 12, borderRadius: radius.group }}>
      <T kind="label">{summaries[0]!.longTransfers < summaries[1]!.longTransfers ? 'A' : 'B'} · Fewer long or uncertain transfers</T>
    </View>}
    {rows.map(([label, key]) => <View key={key} style={[common.row, { borderTopWidth: 1, borderColor: palette.line, paddingTop: 8 }]}>
      <T kind="card" style={{ flex: 1 }}>{String(key === 'days' ? pair[0]!.days : summaries[0]![key])}</T>
      <T kind="small" style={{ flex: 1.8, textAlign: 'center' }}>{label}</T>
      <T kind="card" style={{ flex: 1, textAlign: 'right' }}>{String(key === 'days' ? pair[1]!.days : summaries[1]![key])}</T>
    </View>)}
    <Button mode="soft" onPress={() => setDetails(!details)}>{details ? 'Hide route details' : 'Show stops and transfers'}</Button>
    {details && <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {summaries.map(({ legs, visits }, index) => <View key={index} style={{ flex: 1, gap: spacing.xs }}>
        <T kind="card">{index ? 'B' : 'A'}</T>
        {legs.map((leg, position) => <View key={position}>
          <T kind="label">{cities[leg.from].name} → {cities[leg.to].name}</T>
          <T kind="small">{leg.estimate}</T>
        </View>)}
        <T kind="card">Places</T>
        {visits.map(place => <T key={place.id} kind="small">{place.name}</T>)}
      </View>)}
    </View>}
    <T kind="small">Estimates only. Hours exclude transfers. Changing dates may affect visits and reservations.</T>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {pair.map((item, index) => <Button key={item.name} style={{ flex: 1 }} onPress={() => onSelect(item, start)}>
        {index ? 'Plan B' : 'Plan A'}
      </Button>)}
    </View>
    </>}
  </Sheet>;
}

export function RoutesPage({ compact, onBack, onSelect, catalog, initialCity }: {
  initialCity?: string;
  catalog: Place[];
  compact: boolean; onBack: () => void; onSelect: SelectRoute;
}) {
  const [category, setCategory] = useState<typeof routeCategories[number]>('All');
  const [city, setCity] = useState(cityIds.find(id => id === initialCity && templates.some(item => item.cities.includes(id))));
  const options = templates.filter(item => !city || item.cities.includes(city));
  const [pair, setPair] = useState<RouteTemplate[]>([]);
  const [comparing, setComparing] = useState(false);
  const [start, setStart] = useState(() => templatePreferences(templates[0]!).start);
  function toggle(item: RouteTemplate) {
    if (pair.includes(item)) setPair(pair.filter(value => value !== item));
    else if (pair.length < 2) {
      setPair([...pair, item]);
      if (pair.length === 1) setComparing(true);
    }
  }
  return <View style={{ gap: spacing.sm }}>
    <Button mode="plain" icon="back" onPress={onBack}>Back</Button>
    <T kind="title">Curated routes</T>
    <T kind="small">Choose two routes to compare, or open any card to plan.</T>
    {pair.map((item, index) => <Button key={item.name} mode="soft" onPress={() => toggle(item)}>
      {(index ? 'B · ' : 'A · ') + item.name + '  ×'}
    </Button>)}
    {pair.length === 2 && <Button onPress={() => setComparing(true)}>Compare routes</Button>}
    {comparing && <Comparison {...{ pair, catalog, onSelect, start, setStart }} onClose={() => setComparing(false)} />}
    {city && <Button mode="soft" onPress={() => { setCity(undefined); setCategory('All'); }}>
      {cities[city].name + '  ×'}
    </Button>}
    <View style={common.wrap}>{routeCategories.filter(label => label === 'All' || options.some(item => item.category === label)).map(label =>
      <Chip key={label} label={label} selected={label === category} onPress={() => setCategory(label)} />)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {options.filter(item => category === 'All' || item.category === category).map(template =>
        <View key={template.name} style={{ width: compact ? '100%' : '48%', gap: 6 }}>
          <RouteCard template={template} width="100%" onSelect={onSelect} />
          <Button mode={pair.includes(template) ? 'soft' : 'outline'} onPress={() => {
            if (pair.length === 2 && !pair.includes(template)) { setPair([pair[0]!, template]); setComparing(true); }
            else toggle(template);
          }}>
            {pair.includes(template) ? 'Remove from comparison' : pair.length === 2 ? 'Compare with A' : 'Add to comparison'}
          </Button>
        </View>)}
    </View>
  </View>;
}
