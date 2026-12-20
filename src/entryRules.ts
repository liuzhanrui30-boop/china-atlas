import {sources} from './catalog';
export const entryRules=[
 {name:'Mainland China',visit:'Check passport type, nationality, visit purpose, travel dates, allowed stay and each re-entry.',
  transit:'Check passport eligibility, onward destination, confirmed ticket, approved ports, permitted areas and exact transit duration.',
  authority:'National Immigration Administration',entry:sources.entry,transfer:sources.entry},
 {name:'Hong Kong',visit:'Check your travel document, permitted stay and onward journey with Immigration.',
  transit:'Check transit visa requirements for your document even if you stay airside.',
  authority:'Hong Kong entry rules',entry:sources.hongKongEntry,transfer:sources.hongKongEntry},
 {name:'Macao',visit:'Check visa or entry permit requirements, document validity and proof of onward travel.',
  transit:'Ask if your connection stays in the transfer area. Passing border control for a stopover requires an entry check.',
  authority:'Macao Tourism Office',transitAuthority:'Macao Public Security Police',entry:sources.macaoEntry,transfer:sources.macaoTransit},
 {name:'Taiwan',visit:'Check visa exemption or visa requirements, passport validity and onward ticket for your itinerary.',
  transit:'Confirm airside transfer and through baggage with the airline. If you must enter to collect bags or change airports, check entry rules too.',
  authority:'Bureau of Consular Affairs',entry:sources.taiwanEntry,transfer:sources.taiwanTransit},
] as const;
