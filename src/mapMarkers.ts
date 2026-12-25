import type {markerLayout} from './mapLayout';

type City = ReturnType<typeof markerLayout>[number];
export type CitySlot = {pin: City; label?: City; visible: boolean};

// Only the compact city map uses these slots. Its catalogue is finite.
// Keep a button once visited rather than tearing down the text, number and
// halo on every pan. Hidden entries have neither a hit box nor a tab stop.
// The order of visible pins must still match markerLayout for hit testing.
export function citySlots(previous: readonly CitySlot[], visible: readonly City[]): CitySlot[] {
  const remaining = new Map(visible.map(pin => [pin.id, pin]));
  const slots = previous.map(slot => {
    const pin = remaining.get(slot.pin.id);
    if (!pin) return slot.visible ? {...slot, visible:false} : slot;
    remaining.delete(pin.id);
    return {pin, label:pin.label ? pin : slot.label, visible:true};
  });
  for (const pin of remaining.values()) slots.push({pin, label:pin.label ? pin : undefined, visible:true});
  // A pan preserves relative priority. Only a different route can reorder
  // existing cities. Never sort the live render's previous array in place.
  slots.sort((a,b) => (b.pin.rank || 99) - (a.pin.rank || 99) || b.pin.priority - a.pin.priority);
  return slots;
}

// One position declaration per button. The hit area stays centred even
// when the painted dot or the name is smaller than the minimum target.
export function markerBounds(x: number, y: number, w = 0, h = 0) {
  const width = Math.max(44, w), height = Math.max(44, h);
  return {inset:`${y - (height - h) / 2}px auto auto ${x - (width - w) / 2}px`, width, height};
}
