import {Cloud} from './Cloud';
import { useState } from 'react';
import { TextInput } from 'react-native';
import { cities, type Place } from './catalog';
import { useTranslate } from './language';
import { tripRoute, type Trip } from './planner';
import { readSharedTrip, tripCode } from './transfer';
import { Button, common, Panel, Sheet, T } from './ui';

export function TransferSheet({ showAccount, trip, catalog, onCopy, onImport, onClose }: {
  showAccount?: boolean; trip?: Trip; catalog: Place[]; onCopy: (value: string) => void; onImport: (value: Trip) => void; onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const translate = useTranslate();
  const code = value.trim();
  const restored = code ? readSharedTrip(code, catalog) : undefined;
  return <Sheet title="Transfer itinerary" onClose={onClose}>
    <T>Move a route between devices without an account. Codes contain dates, preferences and sights. Share only with people you trust.</T>
    <Cloud expanded={showAccount} {...{trip,catalog,onImport,onCopy}}/>
    {trip && <>
      <T kind="small">Addresses, checklist progress and personal notes are not included.</T>
      <Button icon="copy" onPress={() => onCopy(tripCode(trip))}>Copy trip code</Button>
    </>}
    <TextInput multiline accessibilityLabel={translate('Paste trip code')} autoCorrect={false} autoCapitalize="none" maxLength={9100}
      style={[common.input, { minHeight: 86, maxHeight: 120 }]} placeholder={translate('Paste trip code')} value={value} onChangeText={setValue} />
    {!!code && !restored && <T>Invalid trip code. Copy the complete code again.</T>}
    {restored && <Panel>
      <T kind="card">{tripRoute(restored.preferences).map(city => cities[city].name).join(' → ')}</T>
      <T>{restored.preferences.start} · {restored.days.length} days</T>
      <Button onPress={() => onImport(restored)}>Save as new trip</Button>
    </Panel>}
  </Sheet>;
}
