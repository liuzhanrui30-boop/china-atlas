type Links = {
  openURL:(url:string)=>Promise<unknown>;
  canOpenURL:(url:string)=>Promise<boolean>;
};

// Linking opens ACTION_VIEW. A tel URI opens the dialer, never ACTION_CALL.
// Prefer a local app. A fallback search only carries the public destination
// or the address selected for this lookup, never a separate starting address.
export async function openAndroidLink(url:string, links:Links) {
  const google=url.startsWith('https://www.google.com/maps/');
  const amap=url.startsWith('https://uri.amap.com/search?');
  const apple=url.startsWith('https://maps.apple.com/directions?');
  const local=url.startsWith('geo:0,0?q=');
  if(!google&&!amap&&!apple&&!local)return links.openURL(url);
  const params=new URLSearchParams(url.slice(url.indexOf('?')+1));
  const target=params.get('destination')||params.get('query')||params.get('keyword')||params.get('q');
  if(!target)return links.openURL(url);
  const encoded=encodeURIComponent(target);
  if(google&&await links.canOpenURL('google.navigation:q=0,0').catch(()=>false)){
    // Preserve transit mode and a chosen origin on the installed app's link.
    try{return await links.openURL(url)}catch{/* App may have been removed. */}
  }
  if(!amap){
    try{return await links.openURL('geo:0,0?q='+encoded)}catch{/* No geo handler. */}
  }
  try{return await links.openURL('androidamap://poi?sourceApplication=ChinaAtlas&keywords='+encoded+'&dev=0')}
  catch{return links.openURL(amap?url:'https://uri.amap.com/search?keyword='+encoded+'&src=ChinaAtlas&callnative=1')}
}
