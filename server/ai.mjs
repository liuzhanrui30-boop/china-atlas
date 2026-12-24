import {require as load} from 'tsx/cjs/api';
import {localRequest} from './sync.mjs';
const {runAgent,defaultModel,agentSettings}=load('./ai-core.mjs',import.meta.url);
export {runAgent,defaultModel,agentSettings};

// Retain the existing injected-settings entry point for local callers.
export function planRequest(req,res,db,json,settings=agentSettings(),request=fetch) {
  return localRequest(req,res,db,json,{
    DEEPSEEK_API_KEY:settings.enabled?settings.key:undefined,
    ATLAS_PLANNER_MODEL:settings.model,
    ATLAS_DAILY_REQUEST_LIMIT:settings.cap,
    ATLAS_DAILY_QUESTION_LIMIT:settings.fairUse
  },request);
}
