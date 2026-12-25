import assert from 'node:assert/strict';

// Parse the actual label independently, so a dropped hour still fails the sums.
export function displayedMinutes(text:string){
  const match=/^(?:(\d+) (?:hr|小时)(?: (\d+) (?:min|分钟))?|(\d+) (?:min|分钟))$/.exec(text);
  assert.ok(match,text);
  const minutes=Number(match[2]??match[3]??0);
  assert.ok(minutes<60,text);
  return Number(match[1]??0)*60+minutes;
}
