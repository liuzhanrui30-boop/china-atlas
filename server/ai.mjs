import { require as load } from 'tsx/cjs/api';
const { input, runAgent, defaultModel, agentSettings } = load('./ai-core.mjs', import.meta.url);
export { runAgent, defaultModel, agentSettings };

export async function planRequest(req,res,db,json,settings=agentSettings(),request=fetch) {
  const {key,model,cap,enabled}=settings;
  if(!enabled) return json(res,503,{error:'Disabled'});
  if(req.headers['content-type']?.split(';')[0]!=='application/json') return json(res,415,{});
  const chunks=[];
  let size=0;
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length;
    if(size>96000){req.resume();return json(res,413,{});}
    chunks.push(chunk);
  }
  let data;
  try {data=input.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));}
  catch {return json(res,400,{});}
  db.exec('CREATE TABLE IF NOT EXISTS planner_limits (date TEXT PRIMARY KEY, total INTEGER NOT NULL)');
  const quota=db.prepare('INSERT INTO planner_limits VALUES (?,1) ON CONFLICT(date) DO UPDATE SET total=total+1 WHERE total < ?');
  const consume=()=>!!quota.run(new Date().toISOString().slice(0,10),cap).changes;
  const cancel=new AbortController();
  res.once('close',()=>cancel.abort());
  const signal=AbortSignal.any([cancel.signal,AbortSignal.timeout(55000)]);
  try {const output=await runAgent(data,{key,model,consume,request,signal});return json(res,200,output);}
  catch(e){if(!res.destroyed)return json(res,e.message==='LIMIT'?429:502,{error:'Agent unavailable'});}
}
