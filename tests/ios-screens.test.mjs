import assert from 'node:assert/strict';
import {test} from 'node:test';
import {all,host,load,press,text} from './ios-host.mjs';
import {billingFixture,billingCases} from './play-warning-fixture.mjs';
import {storeOffers} from './store-fixture.mjs';
import {places} from '../src/catalog.ts';
import notices from '../src/softwareNotices.json' with {type:'json'};

const foreign=/google\s*play|play store|android|安卓|谷歌商店|play\.google\.|atlas-play-review|playcore/i;
const check=view=>assert.doesNotMatch(text(view),foreign);
const settle=()=>new Promise(resolve=>setImmediate(resolve));

for(const zh of [false,true])test('iPhone privacy, terms, licence rows and their actual destinations · '+(zh?'zh':'en'),()=>{
  const {bindings,mount,ui}=host(zh);
  const {Licences}=load('Licences.tsx',bindings);
  const routes={text:[{name:'Example'}],photo:[{name:'Example'}],helper:[{name:'Example'}]};
  const {Credits,LegalDetails}=load('TravelKit.tsx',{...bindings,'./lazyPage':{lazyPage:()=>Licences},
    './providerChoice':{useProviders:()=>routes,useDailyQuestionLimit:()=>37},'./TransportFinder':{},'./PocketCard':{},
    './Translator':{},'./catalog':{},'./cityPhotos':{},'./sightPhotos':{},'./GuideHeader':{},'./phrases':{},
    './toolDirectory':{},'./GuideHeading':{},'./AgencyEntry':{AgencyPrivacy:'AgencyPrivacy'},
    './endpoints':{infoLink:(url,lang)=>url+'/'+lang,privacyURL:'privacy',supportURL:'support'}});
  const urls=[],openUrl=url=>urls.push(url);
  const credits=mount(Credits)({openUrl});
  check(credits);
  assert.match(text(credits),zh?/iCloud.*酒店地址.*预订.*支出.*对话.*钥匙串/:/iCloud.*hotel addresses.*bookings.*expenses.*chats.*Keychain/);
  assert.match(text(credits),zh?/签名交易.*不关联账号.*剩余天数/:/signed transaction.*without an account link.*remaining days/);
  const render=mount(LegalDetails),view=()=>render(all(credits).find(e=>e.type===LegalDetails).props);
  check(view());
  press(view(),'Privacy policy');press(view(),'Help and feedback');
  assert.deepEqual(urls,zh?['privacy/zh','support/zh']:['privacy/en','support/en']);
  press(view(),zh?'使用条款':'Terms of use');
  check(view());
  assert.match(text(view()),/37/);
  press(view(),zh?'开源许可':'Open-source licences');
  const panel=mount(Licences)(all(view()).find(item=>item.type===Licences).props);
  check(panel);
  assert.equal(all(panel).filter(e=>e.type===ui.T&&e.props.selectable).length,notices.length);
  assert.equal(all(panel).filter(e=>e.props.onPress).length,0);
  assert.doesNotMatch(urls.join(' '),foreign);
});

for(const kind of ['local','worker'])test(kind+' iPhone settings and account deletion preserve renewal warnings without a store row',async t=>{
  const {api,token,room,select}=await billingFixture(t,kind);
  const syncURL='https://atlas.example/api/sync';
  const client=load('account.ts',{'./endpoints':{syncURL},'./keyStore':{readKey:async()=>JSON.stringify({api:syncURL,key:token})}},
    async(url,init)=>{assert.equal(url,syncURL);return api.send('/api/sync',JSON.parse(init.body))});
  await client.restoreAccount();
  for(const zh of [false,true]){
    const {mount,bindings}=host(zh);
    let review;
    const {Cloud}=load('Cloud.tsx',{...bindings,'../assets/mark.png':1,'./AssistantAccess':{AssistantAccess:'AssistantAccess'},
      './HelperConsent':{},'./SharedReview':{},'./hosted':{},'./teamRoute':{readRegionalCode:()=>undefined},
      './regionStore':{},'./regionPlan':{},'./transfer':{},'./externalLink':{openLink:()=>assert.fail('Store link')},
      './account':{...client,reviewDeletion:()=>review=client.reviewDeletion(),useAccount:()=>({snapshot:{room,owner:true,revision:0}})}});
    const render=mount(Cloud),view=()=>render({expanded:true,catalog:places});
    press(view(),zh?'设置':'Settings');
    for(const example of billingCases){
      select(example);
      const settings=all(view()).find(e=>e.type==='AssistantAccess');
      assert.equal(settings.props.manageSubscription,null);
      check(view());
      press(view(),zh?'删除账号':'Delete account');
      assert.ok(review);await review;review=undefined;
      const confirmation=view(),words=text(confirmation);
      check(confirmation);
      assert.match(words,zh?/确认 · 删除账号/:/Confirm · Delete account/);
      assert.equal(words.includes(zh?'以免继续扣费':'stop future charges'),example.warn);
      assert.ok(words.indexOf(zh?'个人备份':'personal backups')<words.indexOf(zh?'确认 · 删除账号':'Confirm · Delete account'));
      press(confirmation,'Cancel');
    }
  }
});

for(const zh of [false,true])test('iPhone existing pass states, sign-in methods and an unavailable store · '+(zh?'zh':'en'),async()=>{
  const {bindings,mount,ui}=host(zh);
  const urls=[],status={enabled:true,identityVerified:true,signIn:{google:true,email:true,apple:true},
    playSubscription:true,playBilling:false,playPasses:true,member:true,memberUntil:null,dailyQuestionLimit:37};
  const {Membership}=load('Membership.tsx',{...bindings,'./membershipClient':{},'./TravelDates':{TravelDates:'TravelDates'},
    './endpoints':{privacyURL:'privacy',infoLink:(url,lang)=>url+'/'+lang},'./externalLink':{openLink:async url=>urls.push(url)}});
  const access=load('AssistantAccess.tsx',{...bindings,'./Membership':{Membership},'./HelperConsent':{ConsentSetting:'ConsentSetting'},
    './helperStatus':{useHelperStatus:()=>({status})},'./account':{useAccount:()=>({}),googleWebClient:()=>assert.fail('No external sign-in')},
    './identityBridge':{nativeApple:{available:false},nativeGoogle:{isAvailable:()=>assert.fail('No external sign-in')}}});
  const methods=mount(access.useMethods)(status);
  assert.deepEqual([methods.email,methods.google,methods.apple],[true,false,false]);
  const login=mount(access.VerifiedMethods)({methods});
  assert.match(text(login),zh?/发送邮箱验证码/:/Send email code/);
  assert.doesNotMatch(text(login),/Google|Apple/);
  const render=mount(access.AssistantAccess),settings=()=>render({settings:true,manageSubscription:null});
  press(settings(),zh?'我的会员':'Your membership');
  const startsAt=Date.UTC(2030,4,1),endsAt=Date.UTC(2030,4,18);
  for(const state of ['pending','active','scheduled','ended']){
    status.passes=[{product:'trip',state,startsAt,endsAt,today:'2030-04-04',latestDate:'2030-05-15'}];
    check(settings());
    const props=all(settings()).find(e=>e.type===Membership).props;
    const panel=mount(Membership);
    for(const channel of [undefined,'atlas-web-membership',{available:true,products:()=>assert.fail('No catalogue')}]){
      const view=()=>panel({...props,channel});
      check(view());
      assert.equal(view().type,ui.Sheet);
      const line=bindings['./passDates'].passLine(status.passes[0],zh);
      assert.ok(text(view()).includes(line));
      assert.ok(text(settings()).includes(line));
      assert.doesNotMatch(text(view()),/Restore purchases|恢复购买|Get pass|购买通行证|开通会员/);
      for(const offer of storeOffers(zh))assert.ok(!text(view()).includes(offer.name));
      press(view(),zh?'条款':'Terms');
      check(view());
      press(view(),zh?'隐私':'Privacy');
    }
    panel.unmount();
  }
  await settle();
  assert.equal(urls.length,12);
  assert.ok(urls.every(url=>url===(zh?'privacy/zh':'privacy/en')));
});
