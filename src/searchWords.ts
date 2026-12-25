import { normalize } from './sightNames';

// Keep the original input for display and for questions sent to Helper.
export function searchText(input: string) {
  return input.replace(/\btravel\s+to\b/gi, ' ').trim();
}

// One edit, including a swap of adjacent letters. Never fuzz short names,
// numbers or Chinese characters. Compare whole words, not arbitrary substrings.
function nearWord(query: string, word: string) {
  if (word.length < 5 || Math.abs(word.length - query.length) > 1) return false;
  let i = 0;
  while (i < query.length && query[i] === word[i]) i++;
  if (word.length !== query.length)
    return query.slice(i + Number(query.length > word.length)) === word.slice(i + Number(word.length > query.length));
  return query.slice(i + 1) === word.slice(i + 1) ||
    query[i] === word[i + 1] && query[i + 1] === word[i] && query.slice(i + 2) === word.slice(i + 2);
}

export function spellingMatch(query: string, fields: readonly string[]) {
  return /^[a-z]{5,}$/.test(query) && fields.some(field =>
    field.split(/[^a-zA-Z\u00C0-\u024F\u1E00-\u1EFF’']+/).some(word => nearWord(query, normalize(word))));
}

// Array.sort is stable, so editorial order survives ties.
export function ranked<T>(items: readonly T[], score: (item: T) => number) {
  return items.map(item => ({item, score:score(item)})).filter(hit => hit.score).sort((a,b) => b.score-a.score);
}

export function searchWords(input: string) {
  const query = searchText(input);
  const key = normalize(query);
  const parts = query.split(/\s+/).map(normalize).filter(word => word.length >= 2 && !['in','of','the'].includes(word));
  function score(values: string[]) {
    const fields = values.map(normalize);
    if (fields.includes(key)) return 4;
    if (fields.some(value => value.includes(key))) return 3;
    if (!parts.length || parts.length > 6) return 0;
    const missing = parts.filter(part => !fields.some(value => value.includes(part)));
    if (!missing.length) return parts.length > 1 ? 2 : 0;
    return missing.every(part => spellingMatch(part, values)) ? 1 : 0;
  }
  return {key, parts, score};
}
