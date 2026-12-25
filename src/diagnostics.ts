import {chunk} from './chunks';
import {read,removeKeys,write} from './storage';

const choice='diagnostics-consent-v1';
let suspended=false,screen='start';
let reporter:ReturnType<typeof import('./reporter').install>|undefined;
let loading:Promise<void>|undefined;
export function diagnosticsAllowed(){
  try{return !suspended&&read(choice)==='yes'}catch{return false}
}
// Only render this beside an error the traveller can already see.
export function diagnosticHint(zh:boolean){
  if(suspended||diagnosticsAllowed())return '';
  return zh?'你可以在设置中选择发送诊断。':'You can share diagnostics in Settings.';
}
export function startDiagnostics(){
  if(!diagnosticsAllowed()||reporter||loading)return;
  loading=chunk(()=>import('./reporter')).then(m=>{
    if(diagnosticsAllowed())reporter=m.install(()=>screen,diagnosticsAllowed);
  }).catch(()=>{}).finally(()=>{loading=undefined});
}
export function diagnosticsChoice(allow:boolean){
  suspended=!allow;
  try{
    if(allow){write(choice,'yes');startDiagnostics()}
    else{
      reporter?.stop();reporter=undefined;
      removeKeys([choice,'diagnostics-day','diagnostics-queue']);
    }
    return read(choice)===(allow?'yes':null);
  }catch{return false}
}
export function diagnosticScreen(value:string){screen=value}
export function recordCrash(error:unknown){
  if(reporter)reporter.error(error);
  else if(loading)void loading.then(()=>reporter?.error(error));
}
export function recordTrip(){reporter?.trip()}
