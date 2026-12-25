import { createContext, useContext } from 'react';
import { chineseText } from './dictionary';

export type Language = 'en' | 'zh';
export const LanguageContext = createContext<Language>('en');
export const useLanguage = () => useContext(LanguageContext);
let compiled: { words: object; pattern: RegExp } | undefined;
function fragments(words: Record<string, string>) {
  if (compiled?.words !== words) {
    // Region labels such as North (华北) only make sense on their own.
    const escaped = Object.keys(words).filter(key => !/^(华北|华东|华南|华中|西北|西南|东北)$/.test(words[key]!))
      .sort((a,b) => b.length - a.length).map(key => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    // Before the Chinese text has loaded, nothing matches.
    compiled = { words, pattern: escaped.length ? new RegExp('(^|[^A-Za-z])(' + escaped.join('|') + ')(?![A-Za-z])', 'g') : /(?!)/g };
  }
  return compiled.pattern;
}
export function toChinese(source: string): string {
  const key = source.trim();
  if (!key) return source;
  // Full guide sentences do not need to enter the fragment-matching regex.
  const { words: dictionary, guide } = chineseText();
  if(Object.hasOwn(guide,key))return source.replace(key,()=>guide[key]!);
  if(Object.hasOwn(dictionary,key))return source.replace(key,()=>dictionary[key]!);
  // A dated task joins its parts with a dot. Whole guide sentences inside it still match.
  const parts = key.split(' · ');
  if (parts.length > 1 && parts.some(part => Object.hasOwn(guide, part))) return parts.map(toChinese).join(' · ');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dated = source.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g,
    (_, month: string, day: string) => (months.indexOf(month)+1) + '月' + day + '日');
  return dated.replace(fragments(dictionary), (_, prefix: string, word: string) => prefix + dictionary[word]);
}
// Discover supplies this older translation key for its heart button.
const english = (text: string) => text==='Favorites'?'Favourites':text;
export function useTranslate() { return useLanguage() === 'zh' ? toChinese : english; }
