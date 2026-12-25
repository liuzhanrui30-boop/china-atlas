import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {inventory} from './point-inventory.mjs';
import {client,check,report} from './wikidata-points.mjs';

const args=process.argv.slice(2);
if(args.length&&!(args.length===1&&args[0]==='--offline'))throw Error('Usage: node --import tsx tools/check-points.mjs [--offline]');
const root=fileURLToPath(new URL('../',import.meta.url)),dir=join(root,'dist','review','R4c');
const query=client({cache:join(dir,'wikidata-cache'),offline:args.includes('--offline')});
const points=inventory();
const draft=join(dir,'point-review.md'),output=join(root,'docs','point-review.md');
let results=[];
try{
  await check(points,query,rows=>{
    results=rows;
    if(rows.length%50===0)console.log(rows.length+' / '+points.length+' points');
  });
  const previous=existsSync(output)?readFileSync(output,'utf8'):'';
  writeFileSync(draft,report(results,previous));
  if(results.some(r=>r.decision==='pending'))console.log('Offline draft saved in '+draft);
  else{
    renameSync(draft,output);
    console.log('Review saved in '+output);
  }
}catch(error){
  writeFileSync(draft,report([...results,...points.slice(results.length).map(row=>({...row,decision:'pending',reason:'Awaiting API replies'}))]));
  throw error;
}
