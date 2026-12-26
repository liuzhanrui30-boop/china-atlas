// Same physical line for Chrome and its service worker. A CDP throttle on
// the page alone would give an installing worker a second, unthrottled line.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {extname, resolve, sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {setImmediate as yieldTurn} from 'node:timers/promises';

export const rate=1_600_000/8, latency=150;

export function lineQueue(){
  const pending=[],active=[],log=[];
  let last=0, fraction=0;
  function enqueue(response,path,body,headers,now){
    pending.push({response,path,body,headers,at:0,start:now,ready:now+latency});
  }
  function tick(now){
    if(!active.length){
      fraction=0;
      last=Math.max(last,pending[0]?.ready??now);
    }
    while(pending.length&&pending[0].ready<=now){
      const task=pending.shift();
      if(task.response.destroyed)continue;
      task.response.writeHead(200,task.headers);
      active.push(task);
    }
    const allowance=fraction+rate*Math.max(0,Math.min(100,now-last))/1000;
    last=now;
    let budget=Math.floor(allowance);
    fraction=allowance-budget;
    while(active.length&&budget>0){
      const task=active.shift(),{response,path,body}=task;
      if(response.destroyed)continue;
      // Complete a partial turn on the following tick so a coarse timer
      // cannot repeatedly favour one connection.
      const n=Math.min(512-task.at%512,budget,body.length-task.at);
      response.write(body.subarray(task.at,task.at+n));
      task.at+=n;
      budget-=n;
      if(task.at<body.length){
        if(task.at%512)active.unshift(task);
        else active.push(task);
      }
      else{
        response.end();
        log.push({path,bytes:body.length,start:task.start,end:now});
      }
    }
  }
  return {enqueue,tick,log};
}

export function sharedLine(dir,base,types,worker){
  const line=lineQueue(),files=new Map();
  const server=createServer((request,response)=>{
    try{
      const {pathname}=new URL(request.url,'http://127.0.0.1');
      if(request.method!=='GET'||!pathname.startsWith(base))throw Error();
      const name=decodeURIComponent(pathname.slice(base.length))+(pathname.endsWith('/')?'index.html':'');
      const file=resolve(dir,name),type=types[extname(file)];
      if(!type||!file.startsWith(dir+sep))throw Error();
      const compress=/^(text|application)\/|svg/.test(type);
      if(!files.has(file)){
        const raw=readFileSync(file),data=name==='offline-worker.js'?worker(raw):raw;
        files.set(file,compress?gzipSync(data):data);
      }
      const body=files.get(file);
      line.enqueue(response,name,body,{'Content-Type':type,'Content-Length':body.length,
        'Cache-Control':'public,max-age=3600',...compress?{'Content-Encoding':'gzip'}:{}},performance.now());
    }catch{
      response.writeHead(404);
      response.end();
    }
  });
  // Charge elapsed monotonic time, never a fixed byte allowance per timer
  // tick. On Windows a tick can be considerably longer than requested.
  const pump=setInterval(()=>line.tick(performance.now()),10);
  return {server,log:line.log,close(){
    clearInterval(pump);
    server.close();
    server.closeAllConnections();
  }};
}

export async function dwell(ms){
  // Keep servicing the HTTP queue while waiting. Only the last few ms
  // need a precise event-loop turn, never sleep the network thread.
  const until=performance.now()+ms;
  if(ms>40)await new Promise(resolve=>{
    const timer=setInterval(()=>{
      if(performance.now()<until-32)return;
      clearInterval(timer);
      resolve();
    },10);
  });
  while(performance.now()<until)await yieldTurn();
}
