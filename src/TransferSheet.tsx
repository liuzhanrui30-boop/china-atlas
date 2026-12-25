import {readRegionalCode,pastedCode} from './teamRoute';
import {regionFragment} from './regionStore';
import type {RegionalPreferences} from './regionPlan';
import {TimeChoice,SharedReview,SharedTitle} from './SharedReview';
import {Cloud} from './Cloud';
import { useState } from 'react';
import { TextInput } from 'react-native';
import type { Place } from './catalog';
import { useTranslate } from './language';
import type { Trip } from './planner';
import { readSharedTrip, tripCode } from './transfer';
import { Button, common, Panel, Sheet, T } from './ui';

export function TransferSheet({ showAccount, regional,onRegional,trip, catalog, onCopy, onImport, onClose }: {
  regional?:RegionalPreferences; onRegional:(plan:RegionalPreferences)=>void;
  showAccount?: boolean; trip?: Trip; catalog: Place[]; onCopy: (value: string) => void; onImport: (value: Trip) => void; onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [timing,setTiming]=useState(false);
  const translate = useTranslate();
  const code = pastedCode(value);
  const area = readRegionalCode(code);
  const restored = code ? readSharedTrip(code, catalog) : undefined;
  return <Sheet title="Transfer itinerary" onClose={onClose}>
    <T>Move a route between devices without an account. Codes contain dates, preferences and sights. Share only with people you trust.</T>
    {(regional||trip) && <>
      <T kind="small">Addresses, checklist progress and personal notes are not included.</T>
      {!regional&&<TimeChoice trip={trip} checked={timing} onChange={setTiming}/>}
      <Button icon="copy" onPress={() => onCopy(regional?regionFragment(regional):tripCode(trip!,timing))}>Copy trip code</Button>
    </>}
    <TextInput multiline accessibilityLabel={translate('Paste trip code')} autoCorrect={false} autoCapitalize="none" maxLength={9100}
      style={[common.input, { minHeight: 86, maxHeight: 120 }]} placeholder={translate('Paste trip code')} value={value} onChangeText={setValue} />
    {!!value.trim()&&!area&&!restored&& <T>Invalid trip code. Copy the complete code again.</T>}
    {area&&<Panel>
      <SharedTitle plan={area}/>
      <SharedReview key={code} incoming={area} device={regional??trip} catalog={catalog}/>
      <Button onPress={()=>onRegional(area)}>Preview regional trip</Button>
    </Panel>}
    {restored && <Panel>
      <SharedTitle plan={restored}/>
      <SharedReview key={code} incoming={restored} device={regional??trip} catalog={catalog}/>
      <Button onPress={() => onImport(restored)}>Save as new trip</Button>
    </Panel>}
    <Cloud expanded={showAccount} {...{trip,catalog,onImport,onCopy,regional,onRegional}}/>
  </Sheet>;
}
