import assert from 'node:assert/strict';

// Parse the actual label independently, so a dropped hour still fails the sums.
export function displayedMinutes(text:string,lang:'en'|'zh'){
  const pattern=lang==='zh'?/^([1-9]\d*) 小时(?: ([1-9]\d?) 分钟)?$|^(\d+) 分钟$/:
    /^([1-9]\d*) hr(?: ([1-9]\d?) min)?$|^(\d+) min$/;
  const match=pattern.exec(text);
  assert.ok(match,text);
  const minutes=Number(match[2]??match[3]??0);
  assert.ok(minutes<60,text);
  return Number(match[1]??0)*60+minutes;
}
