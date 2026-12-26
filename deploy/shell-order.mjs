// Keep the first screen and the two most common destinations ahead of the
// rest of the shell. Preserve the export's order within each priority.
export function installOrder(core) {
  const first=['__common','App','__plan','TripPlanner','__city','CityPage','discoverMedia'];
  const rank=path=>{
    const name=path.slice(path.lastIndexOf('/')+1);
    const i=first.findIndex(prefix=>name.startsWith(prefix+'-'));
    if(i>=0)return i;
    if(/^terrain\./.test(name))return 12;
    if(/^mapDetail-/.test(name))return 11;
    if(/^__later-/.test(name))return 10;
    return first.length;
  };
  return [...core].sort((a,b)=>rank(a)-rank(b));
}
