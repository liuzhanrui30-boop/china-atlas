/** Native updates are already applied before the next frame. */
export function flushSync(update: () => void) { update(); }
