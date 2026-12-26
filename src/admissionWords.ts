// A legacy "Ticket" can mean free streets with a paid attraction. Match
// the complete, reviewed tariff so a changed rule cannot inherit an old label.
const labels:Record<string,string> = {
  "Free street access; individual sites extra": "Free street · sights extra",
  "Free waterfront; cruise tickets extra": "Free waterfront · cruises extra",
  "Free lakeside; boats and enclosed sights extra": "Free shore · boat & site fees",
  "Free village access; tea tastings separately priced": "Free village · tea tasting fee",
  "Free lakeside access": "Free lakeside walk",
  "Free district access; some exhibitions charge": "Free · some paid exhibits",
  "Free exterior promenade; stadium admission extra": "Free walk · stadium extra",
  "Free street access; food and mosques extra": "Free walk · food & mosque fees",
  "Free general admission; special exhibitions may cost extra": "Free · special exhibits extra",
  "Free pedestrian street; individual shows may charge": "Free walk · shows may cost",
  "Free Xi’an Museum and grounds": "Free grounds & Xi’an Museum",
  "Free lake paths": "Free lakeside paths",
  "Free general admission; special exhibitions may charge": "Free · special exhibits extra",
  "Free lane access; museums and restaurants extra": "Free walk · food & museum fees",
  "Free public sidewalks": "Free to walk",
  "Free waterfront; galleries ticketed separately": "Free waterfront · galleries paid",
  "Free waterfront; towers separately ticketed": "Free waterfront · towers extra",
  "Included in Wulingyuan pass": "In Wulingyuan pass",
  "Check current access and heritage fee policy": "Check heritage fee",
  "Free lanes, mural hall separately ticketed": "Free lanes · mural hall extra",
  "Free public path, cycle hire extra": "Free path · bike hire extra",
  "Free lanes, museum entry separate": "Free lanes · museum extra",
  "Free park, museum extra": "Free park · museum extra",
  "Free streets, exhibitions vary": "Free streets · fees by exhibit",
  "Free lanes, purchases optional": "Free lanes · no need to buy",
  "Free viewpoints, tram and paid deck in HKD": "Free views · tram, deck fees",
  "Free outdoor Buddha area, cable car in HKD": "Free outdoors · cable car extra",
  "Ticketed in HKD, check exhibition tier": "Ticket · check price in HKD",
  "Free trail, bus fare extra": "Free trail · bus extra",
  "Free mausoleum, transport extra": "Free entry · transport extra",
  "Free lanes, temple and cruise extra": "Free walk · paid temple, cruise",
  "Free park, boats extra": "Free park · boats extra",
  "Free park, winter snow expo extra": "Free park · snow expo fee",
  "Free exterior, performances extra": "Free exterior · shows extra",
  "Free lanes, performances extra": "Free lanes · shows extra",
  "Free streets, houses ticketed separately": "Free streets · houses extra",
  "Free or small fee, costumes extra": "Free or low fee · costume hire",
  "Small fees at lakes": "Small fees",
  "Check the observatory price for your date": "Check price for your date",
  "Prices vary by bath and session": "Fees vary by bath & session",
  "Check the park’s ticket page for the fare and ticket conditions.": "Ticket · check price",
  "Confirm ticket prices and reservation rules with Ocean Park before buying.": "Ticket · check price",
  "Confirm mountain admission, bus and cable car prices separately.": "Entry fee · bus, cable car extra"
};

export function admissionWord(tariff:string|undefined,original:string){
  if(tariff&&Object.hasOwn(labels,tariff))return labels[tariff]!;
  // Simple access descriptions already fit on the card. Keep any price,
  // age exception or booking requirement for the appropriate formatter.
  if(tariff?.startsWith('Free ')&&tariff.length<=32&&!/\d/.test(tariff))return tariff;
  return original==='Ticket'?'Check price':original;
}
