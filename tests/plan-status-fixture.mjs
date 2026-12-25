import {fixtureNow} from './browser-clock.mjs';

// Mirror GET /api/plan/status. Availability, the public listing and the
// signed-in traveller's existing purchases are independent server facts.
export function planStatusFixture(request,{
  enabled=false,email=false,google=false,paused=false,verified=false,free=5,
  play=false,playPasses=false,apple=false,appStoreURL,subscriptions=[],memberUntil=null,
  pass,dailyQuestionLimit=200,
}={}){
  const {accept,authorization}=request.headers();
  const primary=enabled?[{id:'primary',name:'DeepSeek'}]:[];
  const publicInfo={providers:{helper:primary,text:primary,photo:primary},
    ...dailyQuestionLimit?{dailyQuestionLimit}:{}};
  if(accept==='application/vnd.atlas.providers+json')return publicInfo;
  const signedIn=!!authorization,identityVerified=signedIn&&verified;
  const status={enabled,accountRequired:true,signIn:{google:!paused&&google,apple:false,email:!paused&&email},
    signedIn,identityVerified,freeQuestionsLeft:identityVerified?free:0,
    member:signedIn&&memberUntil!==null,memberUntil:signedIn?memberUntil:null};
  if(paused)status.signInPaused=true;
  if(accept==='application/vnd.atlas.status+json'){
    Object.assign(status,publicInfo);
    status.playBilling=play;
    if(play)status.playPasses=playPasses;
    status.billingStores=[...play?['play']:[],...apple?['apple']:[]];
    if(appStoreURL)status.appStoreURL=appStoreURL;
    if(signedIn){
      status.playSubscription=subscriptions.includes('play');
      status.subscriptionStores=subscriptions;
    }
  }
  if(signedIn&&pass){
    status.passes=[pass];
    const now=fixtureNow();
    const next=pass.state==='scheduled'?pass.startsAt:pass.state==='active'?pass.endsAt:undefined;
    if(next>now)status.nextPassChange=next-now;
  }
  return status;
}
