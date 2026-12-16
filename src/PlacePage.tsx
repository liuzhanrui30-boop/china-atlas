import { useState } from 'react';
import { View } from 'react-native';
import { cities, type Place } from './catalog';
import { SightArt } from './SightArt';
import { sightPhoto, sightCredits } from './sightPhotos';
import { photoCredits } from './cityPhotos';
import { ActionSheet, Button, Callout, common, GroupedList, HeroHeader, IconButton, ListRow, Panel, spacing, T } from './ui';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

import {amap,apple,destination,regionalKey} from './visit';

import {Visit,Gallery} from './LiveTools';
import {directions} from './services';
export function PlacePage({ catalog,trip,onPlace,place, favorite, onFavorite, onShare, onBack, onShow, onCopy, openUrl }: {
  catalog:Place[];trip?:import('./planner').Trip;onPlace:(p:Place)=>void;
  place: Place; favorite: boolean; onFavorite: () => void; onShare?: () => void; onBack: () => void;
  onShow: (label: string, chinese: string) => void; onCopy: (text: string) => void; openUrl: (url: string) => void;
}) {
  const [navigation, setNavigation] = useState(false);
  const city = cities[place.city];
  const credit = sightCredits.find(item => item.id === place.id) ??
    (sightPhoto(place) && photoCredits.find(item => item.city === place.city));
  const address = destination(place.id,place.address);
  const key=regionalKey(place.id);
  return <View style={{ gap: spacing.sm }}>
    <HeroHeader title={place.name} subtitle={city.name + ' · ' + place.zone} artwork={<SightArt place={place} hero />}
      onBack={onBack} actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite ? 'Remove favorite' : 'Save favorite'} onPress={onFavorite} />
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare} />}
      </>} />

    <Gallery key={place.id} photo={key} tag={place.id} query={place.name+' '+city.name}/>
    <Visit {...{place,catalog,trip,onPlace}}/>
    {credit ? <Button mode="plain" icon="photo" onPress={() => openUrl(credit.original)}>
      {'Photo · ' + credit.author + ' / ' + ('license' in credit ? credit.license : 'Unsplash')}
    </Button> : <T kind="small">Travel illustration · not a site photo</T>}
    <GroupedList>
      <ListRow title="Ticket price (CNY)" value={place.ticketCny ?? place.price} />
      <ListRow title="Opening hours" value={place.hours ?? 'Check with the venue'} />
      <ListRow title="Suggested duration" value={place.minutes + ' min'} />
      {place.closure !== undefined && <ListRow title="Weekly closure" value={weekdays[place.closure]} warning />}
      <ListRow title="Reservation" value={place.reservation ? 'Reserve ahead' : 'Check with the venue'} />
      <ListRow title="Best time to visit" value={place.bestTime ?? 'Check locally'} />
    </GroupedList>
    <Panel>
      <T kind="heading">How to book</T>
      <T>{place.bookingTip ?? place.reservation ?? 'Check ticket and reservation details with the venue before visiting.'}</T>
      <Button mode="plain" icon="external" onPress={() => openUrl(place.url)}>Open visitor information</Button>
    </Panel>
    <Callout title="Insider tip">{place.insiderTip ?? place.note}</Callout>
    {!!place.insiderTip && place.note !== place.insiderTip && <T>{place.note}</T>}
    <Panel>
      <T kind="heading">Chinese address</T><T raw selectable>{place.address}</T>
      <View style={common.wrap}>
        <Button mode="soft" icon="translate" onPress={() => onShow(place.name, place.address)}>Show to driver</Button>
        <Button mode="outline" icon="map" onPress={() => setNavigation(true)}>Navigate</Button>
      </View>
    </Panel>
    <T kind="small">Guide dated {place.verified}. Confirm current opening, reservations and costs with the venue.</T>
    {navigation && <ActionSheet title="Navigate" onClose={() => setNavigation(false)} actions={[
      { label: 'Amap (高德)', icon: 'pin', onPress: () => openUrl(amap(address)) },
      { label: 'Apple Maps', icon: 'pin', onPress: () => openUrl(apple(address)) },
      ...(['transit','walking','driving'] as const).map(mode=>({label:'Google Maps · '+mode,onPress:()=>openUrl(directions(address,mode))})),
      { label: 'Copy Chinese address', icon: 'copy', onPress: () => onCopy(place.address) },
    ]} />}
  </View>;
}
