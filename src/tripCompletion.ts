export type VisitDay = {date:string; stops:readonly string[]};

// Departure or transfer days may have no sights. Count only a newly marked
// visit on today's last sightseeing day, with every planned visit complete.
export function finishedVisits(days:readonly VisitDay[], today:string, before:readonly string[], after:readonly string[]) {
  const last = days.findLast(day => day.stops.length > 0);
  return last?.date === today && after.length === before.length + 1 &&
    last.stops.some(stop => !before.includes(stop)) &&
    days.every(day => day.stops.every(stop => after.includes(stop)));
}

const day = 86_400_000;
const first = 'review-first-open', attempt = 'review-attempt';
type Device = {read:(key:string)=>string|null;write:(key:string,value:string)=>void};

// Neither key is in the trip database, backup list or account settings.
export function firstOpen(device:Device, now:number) {
  try {
    if (device.read(first) === null) device.write(first, String(now));
  } catch { /* No reliable history means no request. */ }
}

export function reviewGate(device:Device, online:()=>Promise<boolean>, request:()=>Promise<void>, now=Date.now) {
  let checking = false;
  function eligible() {
    const opened = Number(device.read(first)), saved = device.read(attempt), last = Number(saved);
    return Number.isSafeInteger(opened) && opened > 0 && now() - opened >= day &&
      (saved === null || Number.isSafeInteger(last) && last >= opened && now() - last >= 90 * day);
  }
  return async (ready:()=>boolean) => {
    if (checking) return;
    checking = true;
    try {
      if (!ready() || !eligible() || !await online() || !ready() || !eligible()) return;
      // Reserve the attempt before crossing the bridge. Play can silently
      // decline, and neither a rating nor a display result is observable.
      device.write(attempt, String(now()));
      await request();
    } catch { /* Storage, network and Play errors stay off the trip screen. */ }
    finally { checking = false; }
  };
}
