import { createContext, useContext } from 'react';
import chinese from './zh.json';
import venueTranslations from './venueZh.json';
// Full guide sentences do not need to enter the fragment-matching regex.
const guide:Record<string,string>=venueTranslations;

export type Language = 'en' | 'zh';
export const LanguageContext = createContext<Language>('en');
export const useLanguage = () => useContext(LanguageContext);
const dictionary: Record<string, string> = chinese;
const fragments = Object.keys(dictionary).sort((a,b) => b.length - a.length);
const escaped = fragments.map(key => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const pattern = new RegExp('(^|[^A-Za-z])(' + escaped.join('|') + ')(?![A-Za-z])', 'g');
export function toChinese(source: string): string {
  const key = source.trim();
  if (!key) return source;
  if(Object.hasOwn(guide,key))return source.replace(key,()=>guide[key]!);
  if(Object.hasOwn(dictionary,key))return source.replace(key,()=>dictionary[key]!);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dated = source.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g,
    (_, month: string, day: string) => (months.indexOf(month)+1) + '月' + day + '日');
  return dated.replace(pattern, (_, prefix: string, word: string) => prefix + dictionary[word]);
}
const english = (text: string) => text;
export function useTranslate() { return useLanguage() === 'zh' ? toChinese : english; }
