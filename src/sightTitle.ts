// Apply only to catalogue titles. Booking, search, driver and export records
// retain the official name and exact address.
export function sightTitle(name:string){
  return name==='Palace Museum'||name==='Forbidden City · Palace Museum'||name==='The Palace Museum’s central axis'?'Forbidden City':
    name==='故宫博物院'?'故宫':name;
}
