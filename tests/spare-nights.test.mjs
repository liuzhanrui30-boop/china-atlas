import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {buildTrip,cityBlocks,defaultPreferences,itineraryDays,signatureIds} from '../src/planner.ts';
import {hotelStays} from '../src/overnights.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {makePlan,tripSpec} from '../src/agent.ts';

const p=defaultPreferences(5,['hongkong','shenzhen','guangzhou'],'2027-04-10');
test('a spare night goes to the Peak, with the same split in suggestions and Helper',()=>{
  const trip=buildTrip(p),stops=trip.days.flatMap(d=>d.stops);
  for(const id of [...signatureIds(p),'victoria-peak'])assert.ok(stops.includes(id),id);
  assert.deepEqual(hotelStays(trip).map(s=>s.nights),[2,1,1]);
  assert.deepEqual(cityBlocks(itineraryDays(p)),[2,1,2]);
  assert.deepEqual(cityBlocks(makePlan(tripSpec(trip,false)).days),[2,1,2]);
  assert.deepEqual(readSharedTrip(tripCode(trip),places).days,trip.days);
});

test('a night cannot displace bookings, must-sees, excluded places or saved city dates',()=>{
  const original=buildTrip({...p,allocation:[1,2,2]});
  assert.deepEqual(cityBlocks(original.days),[1,2,2]);
  assert.ok(!original.days.some(d=>d.stops.includes('victoria-peak')));
  const saved={...original,preferences:p};
  assert.deepEqual(readSharedTrip(tripCode(saved),places).days,saved.days);
  const pinned=buildTrip(p,places,['oct-loft','shenzhen-bay']);
  assert.deepEqual(cityBlocks(pinned.days),[1,2,2]);
  assert.ok(pinned.days.some(d=>d.stops.includes('oct-loft')));
  const skip=buildTrip({...p,excluded:['victoria-peak']});
  assert.ok(!skip.days.some(d=>d.stops.includes('victoria-peak')));
});
