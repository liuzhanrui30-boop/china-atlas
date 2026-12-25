// Synthetic tariffs, credentials and non-routable endpoint for recorded replies only.
export const secondary={
  ATLAS_SECOND_URL:'https://paper-kite.invalid/v1/chat/completions',
  ATLAS_SECOND_NAME:'Paper Kite Test',ATLAS_SECOND_API_KEY:'recorded-second',ATLAS_SECOND_MODEL:'fixture-model',
  ATLAS_SECOND_MAX_INPUT_TOKENS:'65536',ATLAS_SECOND_INPUT_USD_PER_MILLION:'0.007',
  ATLAS_SECOND_CACHED_INPUT_USD_PER_MILLION:'0.002',ATLAS_SECOND_OUTPUT_USD_PER_MILLION:'0.013'
};
export const country={'x-atlas-play-country':'ZZ'};
export async function choices(api,headers={}){
  const response=await api.send('/api/plan/status',undefined,{headers:{...headers,accept:'application/vnd.atlas.providers+json'}});
  if(!response.ok)throw Error('Provider status '+response.status);
  return (await response.json()).providers;
}
export const grants=route=>({'x-atlas-providers':route.map(p=>p.id).join(',')});

export function recorded(choice,compatible=false){
  const usage={prompt_tokens:40,completion_tokens:10,total_tokens:50,
    ...compatible?{prompt_tokens_details:{cached_tokens:12}}:{prompt_cache_hit_tokens:12,prompt_cache_miss_tokens:28}};
  const {message}=choice;
  return Response.json({usage,choices:[compatible?{...choice,message:{...message,
    content:message.content?[{type:'text',text:message.content}]:null}}:choice]});
}
