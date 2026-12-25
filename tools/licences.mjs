import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n').trim();

// Preserve each library's original notice verbatim. Identical Expo and React
// notices can share one copy, with every covered package listed next to it.
export function notices(){
  const groups=new Map();
  for(const name of Object.keys(JSON.parse(read('package.json')).dependencies)){
    if(name==='tsx')continue; // CLI used by the test and export scripts
    const notice=read('node_modules/'+name+'/LICENSE');
    if(!notice)throw new Error('Missing licence for '+name);
    if(!groups.has(notice))groups.set(notice,[]);
    groups.get(notice).push(name);
  }
  return [...groups].map(([text,packages])=>({packages,text}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  writeFileSync('src/softwareNotices.json',JSON.stringify(notices(),null,2)+'\n');
