import words from './zh.json';
import guide from './venueZh.json';

type Text = { words: Record<string, string>; guide: Record<string, string> };
const text: Text = { words, guide };
export const chineseText = () => text;
export const loadChinese = async () => {};
export const chineseReady = () => true;
