type Text = { words: Record<string, string>; guide: Record<string, string> };
let text: Text = { words: {}, guide: {} };
let ready = false;
let pending: Promise<void> | undefined;

// English visitors open the map without waiting for the Chinese text.
export const chineseText = () => text;
export const chineseReady = () => ready;
export function loadChinese(): Promise<void> {
  return pending ??= Promise.all([import('./zh.json'), import('./venueZh.json')]).then(([words, guide]) => {
    text = { words: words.default, guide: guide.default };
    ready = true;
  }).catch(error => { pending = undefined; throw error; });
}
