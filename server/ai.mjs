import {require as load} from 'tsx/cjs/api';
import {localRequest} from './sync.mjs';
const {runAgent,defaultModel,agentSettings:readSettings}=load('./ai-core.mjs',import.meta.url);
export {runAgent,defaultModel};

// Keep injected limits and the mail adapter available without exposing the
// entire server environment on the serializable settings object.
const environments=new WeakMap();
export function agentSettings(env=process.env) {
  const settings=readSettings(env);
  environments.set(settings,env);
  return settings;
}

// Retain the existing injected-settings entry point for local callers.
export function planRequest(req,res,db,json,settings=agentSettings(),request=fetch) {
  return localRequest(req,res,db,json,Object.assign(Object.create(environments.get(settings)??process.env),{
    DEEPSEEK_API_KEY:settings.enabled?settings.key:undefined,
    ATLAS_PLANNER_MODEL:settings.model,
    ATLAS_DAILY_REQUEST_LIMIT:settings.cap,
    ATLAS_DAILY_QUESTION_LIMIT:settings.fairUse
  }),request);
}
