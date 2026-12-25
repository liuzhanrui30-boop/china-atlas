import type {mapMotion, Point} from './mapMotion';

type Camera = Pick<ReturnType<typeof mapMotion>, 'begin' | 'move' | 'end' | 'busy' | 'stop'>;

// Register at the window only while a pointer that started on this map is
// down. Once the map claims a drag, React's root and RNW's document responder
// need neither the pointer moves nor their parallel touch/mouse events.
export function bindMapDrag(node: HTMLElement, plane: HTMLElement, camera: Camera,
  {panTouch, reduced, direct, start, claim}: {panTouch: boolean; reduced: boolean; direct?: boolean; start: (multiple: boolean) => void; claim: () => void}) {
  const host = node.ownerDocument.defaultView!;
  const pointers = new Map<number, Point>();
  // Rebuild the list only when fingers land or lift. An old pair stays intact
  // until begin() consumes the last sample when a finger lifts.
  let points: Point[] = [];
  const capture = {capture: true, passive: true};
  let bounds: DOMRect, claimed = false, mouse = false, pinch = false;
  const position = (event: PointerEvent) => ({x: event.clientX - bounds.left, y: event.clientY - bounds.top});

  function down(event: PointerEvent) {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) {
      bounds = plane.getBoundingClientRect();
      claimed = pinch = false;
      mouse = event.pointerType === 'mouse';
      host.addEventListener('pointermove', move, capture);
      host.addEventListener('touchmove', touchMove, capture);
      host.addEventListener('mousemove', mouseMove, capture);
    }
    pointers.set(event.pointerId, position(event));
    if (pointers.size === 2) pinch = true;
    start(pinch);
    points = [...pointers.values()];
    camera.begin(points);
    if (claimed) node.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX - bounds.left;
    point.y = event.clientY - bounds.top;
    // A single touch on an unzoomed itinerary map scrolls the surrounding list.
    if (event.pointerType === 'touch' && !panTouch && !pinch) return;
    if (camera.move(points, event.pointerId)) {
      claimed = true;
      for (const id of pointers.keys()) if (!node.hasPointerCapture(id)) node.setPointerCapture(id);
      claim();
    }
    if (claimed) event.stopPropagation();
  }
  function touchMove(event: TouchEvent) {
    if ((!claimed && !direct) || mouse) return;
    // A second finger may be scrolling an unrelated panel.
    for (let i = 0; i < event.changedTouches.length; i++) {
      if (!(claimed ? node : plane).contains(event.changedTouches[i]!.target as Node)) return;
    }
    event.stopPropagation();
  }
  function mouseMove(event: MouseEvent) {
    if (claimed && mouse && (event.buttons & 1)) event.stopPropagation();
  }
  function detach() {
    claimed = false;
    host.removeEventListener('pointermove', move, capture);
    host.removeEventListener('touchmove', touchMove, capture);
    host.removeEventListener('mousemove', mouseMove, capture);
  }
  function end(event: PointerEvent) {
    if (event.type === 'lostpointercapture' && event.target !== node) return;
    if (event.type === 'pointerleave' && (node.hasPointerCapture(event.pointerId) || event.pointerType === 'touch')) return;
    if (!pointers.delete(event.pointerId)) return;
    points = [...pointers.values()];
    if (points.length) camera.begin(points);
    else {
      detach();
      camera.end(reduced || event.type !== 'pointerup');
    }
  }
  node.addEventListener('pointerdown', down);
  // The full map's artwork has only native buttons and SVG click targets.
  // Pointer events own its gesture. Keep the parallel touch lifecycle out
  // of the document responder, leaving the popover and inline maps alone.
  const touchEvents = ['touchstart', 'touchend', 'touchcancel'] as const;
  const localTouch = (event: TouchEvent) => event.stopPropagation();
  if (direct) for (const name of touchEvents) plane.addEventListener(name, localTouch, {passive: true});
  const ends = ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'] as const;
  for (const name of ends) node.addEventListener(name, end);
  return () => {
    detach();
    node.removeEventListener('pointerdown', down);
    if (direct) for (const name of touchEvents) plane.removeEventListener(name, localTouch);
    for (const name of ends) node.removeEventListener(name, end);
    if (pointers.size && camera.busy()) camera.stop();
    pointers.clear();
  };
}
