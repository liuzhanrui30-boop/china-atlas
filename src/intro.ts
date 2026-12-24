// The preview is a prefix of the stored copy. Keep closing quotes with the
// sentence and skip periods inside numbers, initials and common short titles.
export function introPreview(text:string) {
  const ends=/[。！？!?]+[”’」』"')）]*|[.]+[”’"')]*(?=\s|$)/gu;
  let count=0;
  for(const m of text.matchAll(ends)){
    const end=m.index+m[0].length;
    const prefix=text.slice(0,end);
    if(m[0]==='.' && /\b(?:St|Dr|Mr|Ms|Mrs|Prof|Mt|[A-Z])\.$/.test(prefix)) continue;
    if(++count===2) return prefix;
  }
  return text;
}
