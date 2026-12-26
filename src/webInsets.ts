// The export has already laid out the empty root and applied the horizontal
// safe-area padding. Use that same frame for React's first render, then let
// the normal provider track browser chrome, rotation and changed insets.
export function webInsets() {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('root');
  if (!root) return;
  const style = getComputedStyle(root);
  const top = parseFloat(style.getPropertyValue('--atlas-top'));
  const bottom = parseFloat(style.getPropertyValue('--atlas-bottom'));
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
  const box = root.getBoundingClientRect();
  const left = parseFloat(style.paddingLeft), right = parseFloat(style.paddingRight);
  const width = box.width - left - right;
  if (!(width > 0 && box.height > 0)) return;
  return {
    frame: {x: box.left + left, y: box.top, width, height: box.height},
    insets: {top: Math.trunc(top), bottom: Math.trunc(bottom), left: 0, right: 0},
  };
}
