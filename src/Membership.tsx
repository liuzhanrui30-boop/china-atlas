import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,View} from 'react-native';
import {Button,Icon,Sheet,T,common,palette} from './ui';
import {infoLink,privacyURL} from './endpoints';
import {openLink} from './externalLink';
import {useLanguage} from './language';
import {canSell,purchase,restorePurchases,store,type Check,type Store,type StoreOffer} from './billing';
import {checkFor} from './membershipClient';

type Channel='atlas-web-membership'|'atlas-device-membership'|Store;
type Catalogue={check:Check;offers:StoreOffer[]};
export function Membership({member,onClose,onRefresh,channel=Platform.OS==='web'?'atlas-web-membership':Platform.OS==='android'?store:'atlas-device-membership'}:{
  member:boolean;onClose:()=>void;onRefresh:()=>Promise<unknown>;channel?:Channel;
}){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const web=channel==='atlas-web-membership';
  const bridge=typeof channel==='object'&&channel.available?channel:undefined;
  const [catalogue,set]=useState<Catalogue>(),[loading,load]=useState(!!bridge),[selected,choose]=useState(0);
  const [terms,show]=useState(false),[busy,wait]=useState(false),[message,say]=useState('');
  const running=useRef(false);
  useEffect(()=>{
    let alive=true;
    set(undefined);choose(0);load(!!bridge);
    if(bridge){
      // Keep the same account through product lookup, checkout and verification.
      const check=checkFor(lang);
      void check('account').then(async account=>{
        if(!alive||typeof account.obfuscatedAccountId!=='string'||!account.obfuscatedAccountId.trim())return;
        const products=member?[]:await bridge.products(lang).catch(()=>[]);
        if(alive)set({check,offers:products.filter(item=>canSell(item,account))});
      }).catch(()=>{}).finally(()=>{if(alive)load(false)});
    }
    return ()=>{alive=false};
  },[bridge,member,lang]);
  const offers=catalogue?.offers??[],offer=offers[selected];
  async function run(action:'restore'|StoreOffer){
    if(!catalogue||!bridge||running.current||action!=='restore'&&member)return;
    running.current=true;say('');wait(true);
    try{
      const {check}=catalogue;
      const result=action==='restore'?(await restorePurchases(bridge,check)?'active':'missing'):await purchase(bridge,action,check);
      if(result==='cancelled')return;
      if(result!=='missing')set({...catalogue,offers:[]});
      await onRefresh();
      say(result==='active'?t('Membership confirmed.','会员资格已确认。'):result==='pending'?
        t('Waiting for Google Play to confirm.','等待 Google Play 确认。'):t('No active purchase found.','没有找到有效购买记录。'));
    }catch(e){
      const code=e instanceof Error?e.message:'';
      if(code==='membership_unavailable')set(undefined);
      say(code==='purchase_conflict'?t('This purchase belongs to another account.','这笔购买已关联其他账号。'):
        code==='membership_unavailable'?t('This option is no longer available.','此选项已下架。'):
        t('Couldn’t confirm the purchase. Try restoring it later.','暂时无法确认购买，请稍后恢复购买。'));
    }finally{running.current=false;wait(false)}
  }
  return <Sheet title={t('Membership','会员')} onClose={onClose} expanded={offers.length>1}>
    <T raw kind="card">{member?t('You’re a member.','你已是会员。'):t('Keep asking about your trip','继续咨询行程')}</T>
    <T raw>{t('Ask about train connections, opening hours and changes to your plans without using free questions.','咨询火车换乘、开放时间，或调整行程，不消耗免费提问次数。')}</T>
    {web?<T raw>{t('Membership is available in the Android app.','请在安卓应用中开通会员。')}</T>:
      !member&&!offer&&!message?<T raw>{loading?t('Checking options…','正在查看可选方案…'):t('Membership is coming soon. No payment is needed.','会员服务即将开放，暂不收款。')}</T>:null}
    {!!offer&&!member&&<>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Membership options','会员选项')}>
        {offers.map((item,index)=>{
          const detail=item.type==='pass'?item.duration:item.renewal;
          const terms=item.type==='pass'?t('Ends by itself. No renewal.','到期自动结束，不会续订。'):
            t('Renews automatically until you cancel in Google Play.','订阅将自动续订，可随时在 Google Play 取消。');
          const checked=selected===index;
          return <Pressable key={item.type+':'+item.product} accessibilityRole="radio"
            accessibilityLabel={[item.name,item.price,detail,terms].filter(Boolean).join(' · ')}
            accessibilityState={{checked,disabled:busy}} aria-checked={checked} disabled={busy}
            onPress={()=>choose(index)} style={{minHeight:44,minWidth:44,paddingVertical:12,gap:4,borderBottomWidth:1,borderColor:palette.separator}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
              <T raw kind="card" style={{flex:1,minWidth:0}}>{item.name}</T>
              {checked&&<Icon name="done"/>}
            </View>
            <T raw>{item.price}</T>
            {!!detail&&<T raw kind="small">{detail}</T>}
            <T raw kind="small">{terms}</T>
          </Pressable>;
        })}
      </View>
      <Button style={{alignSelf:'stretch'}} disabled={busy} onPress={()=>void run(offer)}>{offer.type==='pass'?t('Get pass','购买通行证'):t('Join','开通会员')}</Button>
    </>}
    {!!message&&<View accessibilityLiveRegion="polite"><T raw>{message}</T></View>}
    {catalogue&&<Button mode="soft" style={{alignSelf:'stretch'}} disabled={busy} onPress={()=>void run('restore')}>{t('Restore purchases','恢复购买')}</Button>}
    <View testID={web?'atlas-web-membership':'atlas-device-membership'} style={common.wrap}>
      <Button mode="plain" onPress={()=>show(!terms)}>{t('Terms','条款')}</Button>
      <Button mode="plain" onPress={()=>void openLink(infoLink(privacyURL,lang)).catch(()=>say(t('Couldn’t open Privacy.','无法打开隐私页面。')))}>{t('Privacy','隐私')}</Button>
    </View>
    {terms&&<T raw kind="small">{t('Membership is for one account. Check the price and dates in Google Play before purchase. For subscriptions, cancel in Google Play before renewal. Deleting your account does not cancel a subscription. Answers are for planning only.','会员仅限一个账号使用。购买前请在 Google Play 查看价格和日期。如需取消订阅，请在续订前到 Google Play 取消。删除账号不会取消订阅。回答仅供规划行程参考。')}</T>}
  </Sheet>;
}
