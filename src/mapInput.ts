import type {mapMotion, Point} from './mapMotion';

type Camera = Pick<ReturnType<typeof mapMotion>, 'begin' | 'move' | 'end' | 'busy' | 'stop'>;

// Only the map starts a session. Its pointer IDs are the sole input stream.
// React listens in capture on an ancestor, before a DOM listener on the map
// itself could stop a move. Keep the pre-React filter only for this contact.
export function bindMapDrag(node: HTMLElement, plane: HTMLElement, camera: Camera,
  {panTouch, reduced, direct, start, claim}: {panTouch: boolean; reduced: boolean; direct?: boolean; start: (multiple: boolean) => void; claim: () => void}) {
  const host = node.ownerDocument.defaultView!;
  const pointers = new Map<number, Point>();
  // Rebuild the list only when fingers land or lift. An old pair stays intact
  // until begin() consumes the last sample when a finger lifts.
  let points: Point[] = [];
  const capture = {capture: true, passive: true};
  const passive = {passive:true};
  let bounds: DOMRect, claimed = false, mouse = false, pinch = false;
  const position = (event: PointerEvent) => ({x: event.clientX - bounds.left, y: event.clientY - bounds.top});

  function down(event: PointerEvent) {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (pointers.size && (mouse || event.pointerType === 'mouse')) return;
    if (!pointers.size) {
      bounds = plane.getBoundingClientRect();
      claimed = pinch = false;
      mouse = event.pointerType === 'mouse';
      host.addEventListener('pointermove', move, capture);
      if (mouse) host.addEventListener('mousemove', discardMouse, capture);
      else host.addEventListener('touchmove', discardTouch, capture);
    }
    pointers.set(event.pointerId, position(event));
    if (pointers.size === 2) pinch = true;
    start(pinch);
    points = [...pointers.values()];
    camera.begin(points);
    // A second contact makes this a pinch even before either finger moves.
    // Transfer implicit child capture outside the hot move handler.
    if (pinch) capturePointers();
  }
  function capturePointers() {
    for (const id of pointers.keys()) if (!node.hasPointerCapture(id)) node.setPointerCapture(id);
  }
  function move(event: PointerEvent) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX - bounds.left;
    point.y = event.clientY - bounds.top;
    // A single touch on an unzoomed itinerary map scrolls the surrounding list.
    if (event.pointerType === 'touch' && !panTouch && !pinch) return;
    if (camera.move(points)) {
      claimed = true;
      if (!pinch) capturePointers();
      claim();
    }
    if (claimed || direct) event.stopPropagation();
  }
  // touch-action disables native scrolling here, but Chrome still dispatches
  // compatibility events to the original touch target. Discard them before
  // React without reading positions, scheduling frames or entering the camera.
  function discardTouch(event: TouchEvent) {
    if (!claimed && !direct) return;
    for (let i = 0; i < event.changedTouches.length; i++) {
      if (!(claimed ? node : plane).contains(event.changedTouches[i]!.target as Node)) return;
    }
    event.stopPropagation();
  }
  function discardMouse(event: MouseEvent) {
    if (claimed && mouse && (event.buttons & 1)) event.stopPropagation();
  }
  function detach() {
    claimed = false;
    host.removeEventListener('pointermove', move, capture);
    if (mouse) host.removeEventListener('mousemove', discardMouse, capture);
    else host.removeEventListener('touchmove', discardTouch, capture);
  }
  function end(event: PointerEvent) {
    if (event.type === 'lostpointercapture' && event.target !== node) return;
    if (event.type === 'pointerleave' && (node.hasPointerCapture(event.pointerId) || event.pointerType === 'touch')) return;
    const point = pointers.get(event.pointerId);
    if (!point) return;
    if (claimed && event.type === 'pointerup' &&
        (event.clientX - bounds.left !== point.x || event.clientY - bounds.top !== point.y)) {
      // A lift can carry a newer sample than the last delivered move.
      // Consume it while the previous pair is still intact.
      point.x = event.clientX - bounds.left;
      point.y = event.clientY - bounds.top;
      camera.move(points);
    }
    pointers.delete(event.pointerId);
    points = [...pointers.values()];
    if (points.length) camera.begin(points);
    else {
      detach();
      camera.end(reduced || event.type !== 'pointerup');
    }
  }
  node.addEventListener('pointerdown', down, passive);
  // The full map's artwork has only native buttons and SVG click targets.
  // Pointer events own its gesture. Keep the parallel touch lifecycle out
  // of the document responder, leaving the popover and inline maps alone.
  const touchEvents = ['touchstart', 'touchend', 'touchcancel'] as const;
  const localTouch = (event: TouchEvent) => event.stopPropagation();
  if (direct) for (const name of touchEvents) plane.addEventListener(name, localTouch, passive);
  const ends = ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'] as const;
  for (const name of ends) node.addEventListener(name, end, passive);
  return () => {
    detach();
    node.removeEventListener('pointerdown', down);
    if (direct) for (const name of touchEvents) plane.removeEventListener(name, localTouch);
    for (const name of ends) node.removeEventListener(name, end);
    if (pointers.size && camera.busy()) camera.stop();
    pointers.clear();
  };
}
