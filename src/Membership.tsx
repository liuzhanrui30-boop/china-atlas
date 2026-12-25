import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Platform,Pressable,View} from 'react-native';
import {Button,Icon,Sheet,T,common,palette,radius} from './ui';
import {infoLink,privacyURL,termsURL} from './endpoints';
import {bookingPolicy} from './partnerPolicy';
import {openLink} from './externalLink';
import {useLanguage} from './language';
import {accountHandle,listedOffer,purchase,restorePurchases,store,validDate,waitingForPlay,type Check,type Pass,type Store,type StoreOffer} from './billing';
import {checkFor} from './membershipClient';
import {holdMembership} from './membershipActivity';
import {chinaDay,passLine,pendingPass} from './passDates';
import {TravelDates} from './TravelDates';
import {membershipBenefit,membershipTerms} from './terms';

type Channel='atlas-web-membership'|'atlas-device-membership'|Store;
type Refund={id:string;account:string;pass:boolean};
type Catalogue={check:Check;refunds?:Refund[];offers:StoreOffer[];today?:string;latestDate?:string;passes?:Pass[];cleared?:boolean};

export function Membership({member,passes,appStoreURL,appleSubscription,dailyQuestionLimit,manageOnly=false,configured=true,playPasses=false,tripStart,onClose,onRefresh,channel=Platform.OS==='web'?'atlas-web-membership':store}:{
  member:boolean;appStoreURL?:string;appleSubscription?:boolean;dailyQuestionLimit?:number;manageOnly?:boolean;configured?:boolean;playPasses?:boolean;passes?:Pass[];tripStart?:string;onClose:()=>void;onRefresh:()=>Promise<unknown>;channel?:Channel;
}){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const policy=bookingPolicy(zh,Platform.OS);
  const web=Platform.OS!=='ios'&&channel==='atlas-web-membership';
  const bridge=configured&&typeof channel==='object'&&channel.available&&(Platform.OS!=='ios'||channel.apple)?channel:undefined;
  const [catalogue,set]=useState<Catalogue>(),[loading,load]=useState(!!bridge),[selected,choose]=useState(-1);
  const [terms,show]=useState(false),[busy,wait]=useState(false),[message,say]=useState('');
  const [choice,enter]=useState<string>(),[editing,edit]=useState<Pass>();
  const running=useRef(false);
  useLayoutEffect(holdMembership,[]);
  useEffect(()=>{
    let alive=true;
    set(undefined);choose(-1);load(!!bridge);
    if(bridge){
      const check=checkFor(lang);
      void check('account').then(async account=>{
        const handle=accountHandle(account);
        if(!alive||typeof handle!=='string'||!handle.trim())return;
        const allowed=account.supportedProducts;
        if(!Array.isArray(allowed)||!allowed.length)return;
        const held=account.passes??passes??[];
        const waiting=await waitingForPlay(bridge,held).catch(()=>true);
        const refunds:Refund[]=[];
        if(bridge.apple&&account.appAccountToken){
          for(const item of await bridge.apple.refunds(handle,account.refundHashes??[]).catch(()=>[])){
            const product=allowed.find(p=>p.product===item.product);
            if(product)refunds.push({id:item.transactionId,account:handle,pass:product.type==='pass'});
          }
        }
        const products=waiting||manageOnly||bridge.apple&&(!dailyQuestionLimit||appleSubscription)?[]:await bridge.products(lang,allowed).catch(()=>[]);
        const offers=products.map(item=>listedOffer(item,account,zh))
          .filter((item):item is StoreOffer=>!!item&&(!member||item.type==='pass'))
          .sort((a,b)=>Number(a.type==='subscription')-Number(b.type==='subscription'));
        if(alive){
          set({check,offers,refunds,today:account.today,latestDate:account.latestDate,passes:account.passes,cleared:!!held.length&&!waiting});
          choose(offers.length===1?0:-1);
        }
      }).catch(()=>{}).finally(()=>{if(alive)load(false)});
    }
    return ()=>{alive=false};
  },[bridge,manageOnly,member,lang,dailyQuestionLimit,appleSubscription,passes?.length,passes?.[0]?.state]);
  const owned=(passes??catalogue?.passes??[]).filter(p=>p.state!=='ended'||!catalogue?.cleared);
  const offers=manageOnly||owned.length?[]:catalogue?.offers??[],offer=offers[selected];
  const changing=editing?.state==='scheduled'?editing:undefined;
  const today=changing?.today??catalogue?.today,latest=changing?.latestDate??catalogue?.latestDate;
  const inRange=(day:string)=>validDate(day,today,latest);
  const suggestion=tripStart&&inRange(tripStart)?tripStart:undefined;
  const date=choice??suggestion??today;
  const valid=!!date&&inRange(date);
  const stretch={alignSelf:'stretch' as const};
  const link={justifyContent:'flex-start' as const};
  const includes=membershipBenefit(zh,dailyQuestionLimit);
  const dateField=today&&latest&&inRange(today)&&inRange(latest)&&date&&<View style={common.stack}>
    <TravelDates start={date} passWindow={{today,latestDate:latest}} disabled={busy} onChange={enter}/>
    <View style={common.wrap}>
      <Button mode="soft" disabled={busy} onPress={()=>enter(today)}>{t('Start today','今天生效')}</Button>
      {!!suggestion&&<Button mode="soft" disabled={busy} onPress={()=>enter(suggestion)}>{t('Use trip start','按行程开始日')}</Button>}
    </View>
  </View>;

  async function run(action:'restore'|'schedule'|StoreOffer|Refund){
    if(running.current)return;
    const release=holdMembership();
    running.current=true;say('');wait(true);
    try{
      if(typeof action==='object'&&'account' in action){
        if(!bridge?.apple||!catalogue)return;
        const current=await catalogue.check('account');
        if(current.appAccountToken!==action.account)throw Error('purchase_conflict');
        if(await bridge.apple.refund(action.id,action.account,current.refundHashes??[])==='submitted')
          say(t('Request sent. Apple may take up to 48 hours to decide.','已提交申请。Apple 可能需要最多 48 小时审核。'));
        return;
      }
      if(action==='schedule'){
        if(!changing||!valid||!date)return;
        const check=catalogue?.check??checkFor(lang);
        const result=await check('schedule',undefined,{product:changing.product,startsAt:changing.startsAt,startDate:date});
        if(catalogue)set({...catalogue,passes:result.passes});
        edit(undefined);enter(undefined);await onRefresh();
        return;
      }
      if(!catalogue||!bridge)return;
      const {check}=catalogue;
      const result=action==='restore'?(await restorePurchases(bridge,check)?'active':'missing'):
        await purchase(bridge,action,check,action.type==='pass'&&date!==today?date:undefined);
      if(result==='cancelled')return;
      if(result!=='missing'&&result!=='released')set({...catalogue,offers:[]});
      const refreshed=await onRefresh() as {passes?:Pass[]}|undefined;
      if(refreshed?.passes?.length)return;
      say(result==='active'?t('Membership confirmed.','会员资格已确认。'):result==='pending'?
        bridge.apple?t('Waiting for purchase approval.','正在等待购买批准。'):pendingPass(zh):result==='released'?
        bridge.apple?t('This purchase is no longer active.','这笔购买已失效。'):
        t('Your previous pass ended. You can buy again.','上一张通行证已到期，可以重新购买。'):result==='missing'?
        t('No active purchase found.','没有找到有效购买记录。'):t('Pass confirmed.','通行证已确认。'));
    }catch(e){
      if(typeof action==='object'&&'account' in action){
        say(t('Couldn’t request a refund. Try again later.','暂时无法申请退款，请稍后重试。'));
        return;
      }
      const code=e instanceof Error?e.message:'';
      if(code==='membership_unavailable')set(undefined);
      if(code==='invalid_start'||code==='store_retry'||bridge?.apple&&code==='purchase_conflict')await onRefresh();
      say(code==='purchase_conflict'&&bridge?.apple?t(
        'This purchase belongs to another China Atlas account. Sign in to that account with Apple, Google or email, or delete it first.',
        '这笔购买属于另一个 China Atlas 账号。请用购买时的 Apple、Google 或邮箱登录该账号，或先删除该账号。'):
        code==='purchase_conflict'?t('This purchase belongs to another account.','这笔购买已关联其他账号。'):
        code==='invalid_start'?t('Check the start date and try again.','请核对生效日期后重试。'):
        code==='membership_unavailable'?t('This option is no longer available.','此选项已下架。'):
        t('Couldn’t confirm the purchase. Try restoring it later.','暂时无法确认购买，请稍后恢复购买。'));
    }finally{running.current=false;wait(false);release()}
  }

  return <Sheet title={t('Membership','会员')} onClose={onClose} expanded={offers.length>1||!!editing}>
    {owned.map(pass=><View key={(pass.store??'')+pass.product+(pass.state==='pending'?'':pass.startsAt)} style={{gap:8}}>
      <T raw kind="card">{passLine(pass,zh)}</T>
      {pass.state==='scheduled'&&(pass.store==='apple')===(Platform.OS==='ios')&&(changing?.product===pass.product?<>{dateField}
        <Button style={stretch} disabled={busy||!date||!valid||date===chinaDay(pass.startsAt)} onPress={()=>void run('schedule')}>{t('Save start date','保存生效日期')}</Button>
        <Button mode="plain" style={link} disabled={busy} onPress={()=>{edit(undefined);enter(undefined)}}>{t('Cancel','取消')}</Button>
      </>:<Button mode="plain" style={link} disabled={busy} onPress={()=>{edit(pass);enter(chinaDay(pass.startsAt))}}>{t('Change start date','更改生效日期')}</Button>)}
    </View>)}
    {!owned.length&&member&&<T raw kind="card">{t('You’re a member.','你已是会员。')}</T>}
    {manageOnly?null:web&&appStoreURL?<Button mode="plain" style={link}
      onPress={()=>void openLink(appStoreURL).catch(()=>say(t('Couldn’t open the App Store.','无法打开 App Store。')))}>
      {t('Buy membership in the iPhone app.','可在 iPhone 应用中购买会员。')}</Button>:Platform.OS!=='ios'&&web?<T raw>{playPasses?t('Trip passes are sold in the Android app.','旅行通行证在安卓应用中出售。'):
      t('Membership is available in the Android app.','可在安卓应用中开通会员。')}</T>:
      !member&&!owned.length&&!offers.length&&!message?<T raw>{loading?t('Loading plans…','正在加载方案…'):t('Membership isn’t available yet. No payment is needed.','会员服务暂未开放，无需付款。')}</T>:null}
    {!!offers.length&&<>
      <T raw>{t('Membership is optional. You can plan and save trips for free.','会员为可选服务。规划和保存行程免费。')}</T>
      {member&&<T raw kind="small">{t('Overlapping days count only once.','重叠的日期只计算一次。')}</T>}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Membership options','会员选项')}>
        {offers.map((item,index)=>{
          const duration=item.type==='pass'?item.duration:undefined;
          const period=item.type==='subscription'?item.renewal:undefined;
          const renewal=item.type==='pass'?t('Ends by itself. No renewal.','到期自动结束，不会续订。'):
            Platform.OS==='ios'?t('Renews automatically until you cancel.','订阅将自动续订，直至你取消。'):t('Renews automatically until you cancel in Google Play.','订阅将自动续订，可随时在 Google Play 取消。');
          const checked=selected===index;
          return <Pressable key={item.type+':'+item.product+':'+index} accessibilityRole="radio"
            accessibilityLabel={[item.name,duration,item.price,period,includes,renewal].filter(Boolean).join(' · ')}
            accessibilityState={{checked,disabled:busy}} aria-checked={checked} disabled={busy}
            onPress={()=>{choose(index);edit(undefined);enter(undefined);say('')}} style={{minHeight:44,minWidth:44,paddingVertical:12,gap:4,borderBottomWidth:1,borderColor:palette.separator}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
              <T raw kind="card" style={{flex:1,minWidth:0}}>{item.name}</T>
              {checked?<Icon name="done"/>:<View style={{width:18,height:18,borderRadius:radius.round,borderWidth:1,borderColor:palette.accent}}/>}
            </View>
            {!!duration&&<T raw>{duration}</T>}
            <T raw>{item.price}</T>
            {!!period&&<T raw kind="small">{period}</T>}
            <T raw kind="small">{includes}</T>
            <T raw kind="small">{renewal}</T>
          </Pressable>;
        })}
      </View>
      {offer?.type==='pass'&&dateField}
      {offer&&<Button style={stretch} disabled={busy||offer.type==='pass'&&!!today&&!valid} onPress={()=>void run(offer)}>{offer.type==='pass'?t('Get pass','购买通行证'):t('Join','开通会员')}</Button>}
    </>}
    {!!message&&<View accessibilityLiveRegion="polite"><T raw>{message}</T></View>}
    {catalogue&&<Button mode={owned.length?'plain':'soft'} style={owned.length?link:stretch} disabled={busy} onPress={()=>void run('restore')}>{t('Restore purchases','恢复购买')}</Button>}
    {catalogue?.refunds?.map(item=><Button key={item.id} mode="plain" style={link} disabled={busy} onPress={()=>void run(item)}>
      {item.pass?t('Request a pass refund','申请通行证退款'):t('Request a subscription refund','申请订阅退款')}</Button>)}
    <View testID={web?'atlas-web-membership':'atlas-device-membership'} style={common.wrap}>
      <Button mode="plain" style={link} onPress={()=>show(!terms)}>{t('Terms','条款')}</Button>
      <Button mode="plain" style={link} onPress={()=>void openLink(infoLink(privacyURL,lang)).catch(()=>say(t('Couldn’t open Privacy.','无法打开隐私页面。')))}>{t('Privacy','隐私')}</Button>
    </View>
    {terms&&<T raw kind="small">{membershipTerms(zh,dailyQuestionLimit,!!appStoreURL||web&&!!(appleSubscription||passes?.some(p=>p.store==='apple')))}</T>}
    {terms&&policy&&<T raw kind="small">{policy.terms}</T>}
    {(Platform.OS==='ios'||terms)&&<Button mode="plain" style={link} icon="external" onPress={()=>void openLink(infoLink(termsURL,lang))
      .catch(()=>say(t('Couldn’t open the terms. Try again later.','无法打开使用条款，请稍后重试。')))}>
      {t('Read full terms','阅读完整使用条款')}</Button>}
  </Sheet>;
}
