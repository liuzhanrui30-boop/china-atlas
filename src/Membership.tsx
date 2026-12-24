import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,TextInput,View} from 'react-native';
import {Button,Icon,Sheet,T,common,palette,radius} from './ui';
import {infoLink,privacyURL} from './endpoints';
import {openLink} from './externalLink';
import {useLanguage} from './language';
import {canSell,chinaDay,purchase,restorePurchases,store,validDate,waitingForPlay,type Check,type Pass,type Store,type StoreOffer} from './billing';
import {checkFor} from './membershipClient';

type Channel='atlas-web-membership'|'atlas-device-membership'|Store;
type Catalogue={check:Check;offers:StoreOffer[];today?:string;latestDate?:string;passes?:Pass[];cleared?:boolean};

export function passLine(pass:Pass,zh:boolean){
  switch(pass.state){
    case 'pending':return zh?'等待 Google Play 确认。':'Waiting for Google Play to confirm.';
    case 'scheduled':return zh?'通行证将于 '+chinaDay(pass.startsAt)+' 生效':'Your pass starts on '+chinaDay(pass.startsAt);
    case 'active':return (zh?'通行证有效期至 ':'Your pass runs until ')+chinaDay(pass.endsAt);
    case 'ended':return zh?'通行证已到期，等待 Google Play 确认。':'Your pass ended. Waiting for Google Play.';
  }
}

export function Membership({member,passes,tripStart,onClose,onRefresh,channel=Platform.OS==='web'?'atlas-web-membership':Platform.OS==='android'?store:'atlas-device-membership'}:{
  member:boolean;passes?:Pass[];tripStart?:string;onClose:()=>void;onRefresh:()=>Promise<unknown>;channel?:Channel;
}){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const web=channel==='atlas-web-membership';
  const bridge=typeof channel==='object'&&channel.available?channel:undefined;
  const [catalogue,set]=useState<Catalogue>(),[loading,load]=useState(!!bridge),[selected,choose]=useState(-1);
  const [terms,show]=useState(false),[busy,wait]=useState(false),[message,say]=useState('');
  const [date,enter]=useState(''),[editing,edit]=useState<Pass|'new'>();
  const running=useRef(false);
  useEffect(()=>{
    let alive=true;
    set(undefined);choose(-1);load(!!bridge);
    if(bridge){
      const check=checkFor(lang);
      void check('account').then(async account=>{
        if(!alive||typeof account.obfuscatedAccountId!=='string'||!account.obfuscatedAccountId.trim())return;
        const allowed=account.supportedProducts??[];
        const held=account.passes??passes??[];
        const waiting=await waitingForPlay(bridge,held).catch(()=>true);
        const products=waiting?[]:await bridge.products(lang,allowed).catch(()=>[]);
        const offers=products.filter(item=>canSell(item,account)&&(!member||item.type==='pass'))
          .sort((a,b)=>Number(a.type==='subscription')-Number(b.type==='subscription'));
        if(alive){
          set({check,offers,today:account.today,latestDate:account.latestDate,passes:account.passes,cleared:!!held.length&&!waiting});
          choose(offers.length===1?0:-1);
        }
      }).catch(()=>{}).finally(()=>{if(alive)load(false)});
    }
    return ()=>{alive=false};
  },[bridge,member,lang,passes?.length,passes?.[0]?.state]);
  const owned=(passes??catalogue?.passes??[]).filter(p=>p.state!=='ended'||!catalogue?.cleared);
  const offers=owned.length?[]:catalogue?.offers??[],offer=offers[selected];
  const changing=editing&&editing!=='new'&&editing.state==='scheduled'?editing:undefined;
  const today=changing?.today??catalogue?.today,latest=changing?.latestDate??catalogue?.latestDate;
  const valid=!date||validDate(date,today,latest);
  const suggestion=tripStart&&tripStart!==today&&validDate(tripStart,today,latest)?tripStart:undefined;
  const stretch={alignSelf:'stretch' as const};
  const includes=t('Unlimited Helper questions','小助手不限提问次数');
  const dateField=<View style={{gap:8}}>
    <T raw kind="small">{t('China time','中国时间')+' · '+today+' – '+latest}</T>
    <TextInput style={common.input} accessibilityLabel={t('Pass start date','通行证生效日期')} autoCorrect={false}
      placeholder={t('YYYY-MM-DD','年-月-日')} placeholderTextColor={palette.muted} value={date} maxLength={10}
      editable={!busy} onChangeText={value=>enter(value.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'))}/>
    {!valid&&<T raw kind="small">{t('Choose a date in this range.','请选择范围内的日期。')}</T>}
    <View style={common.wrap}>
      <Button mode="plain" disabled={busy} onPress={()=>enter(changing?today??'':'')}>{t('Start today','今天生效')}</Button>
      {!!suggestion&&<Button mode="plain" disabled={busy} onPress={()=>enter(suggestion)}>{t('Use trip start · ','按行程开始日 · ')+suggestion}</Button>}
    </View>
  </View>;

  async function run(action:'restore'|'schedule'|StoreOffer){
    if(running.current)return;
    running.current=true;say('');wait(true);
    try{
      if(action==='schedule'){
        if(!changing||!valid||!date)return;
        const check=catalogue?.check??checkFor(lang);
        const result=await check('schedule',undefined,{product:changing.product,startsAt:changing.startsAt,startDate:date});
        if(catalogue)set({...catalogue,passes:result.passes});
        edit(undefined);enter('');await onRefresh();
        return;
      }
      if(!catalogue||!bridge)return;
      const {check}=catalogue;
      const result=action==='restore'?(await restorePurchases(bridge,check)?'active':'missing'):
        await purchase(bridge,action,check,action.type==='pass'&&date?date:undefined);
      if(result==='cancelled')return;
      if(result!=='missing'&&result!=='released')set({...catalogue,offers:[]});
      const refreshed=await onRefresh() as {passes?:Pass[]}|undefined;
      if(refreshed?.passes?.length)return;
      say(result==='active'?t('Membership confirmed.','会员资格已确认。'):result==='pending'?
        t('Waiting for Google Play to confirm.','等待 Google Play 确认。'):result==='released'?
        t('Your previous pass ended. You can buy again.','上一张通行证已到期，可以重新购买。'):result==='missing'?
        t('No active purchase found.','没有找到有效购买记录。'):t('Pass confirmed.','通行证已确认。'));
    }catch(e){
      const code=e instanceof Error?e.message:'';
      if(code==='membership_unavailable')set(undefined);
      if(code==='invalid_start'||code==='store_retry')await onRefresh();
      say(code==='purchase_conflict'?t('This purchase belongs to another account.','这笔购买已关联其他账号。'):
        code==='invalid_start'?t('Check the start date and try again.','请核对生效日期后重试。'):
        code==='membership_unavailable'?t('This option is no longer available.','此选项已下架。'):
        t('Couldn’t confirm the purchase. Try restoring it later.','暂时无法确认购买，请稍后恢复购买。'));
    }finally{running.current=false;wait(false)}
  }

  return <Sheet title={t('Membership','会员')} onClose={onClose} expanded={offers.length>1||!!editing} form={!!editing}>
    {owned.map(pass=><View key={pass.product} style={{gap:8}}>
      <T raw kind="card">{passLine(pass,zh)}</T>
      {pass.state==='scheduled'&&(changing?.product===pass.product?<>{dateField}
        <Button style={stretch} disabled={busy||!date||!valid||date===chinaDay(pass.startsAt)} onPress={()=>void run('schedule')}>{t('Save start date','保存生效日期')}</Button>
        <Button mode="plain" disabled={busy} onPress={()=>{edit(undefined);enter('')}}>{t('Cancel','取消')}</Button>
      </>:<Button mode="plain" disabled={busy} onPress={()=>{edit(pass);enter(chinaDay(pass.startsAt))}}>{t('Change start date','更改生效日期')}</Button>)}
    </View>)}
    {!owned.length&&member&&<T raw kind="card">{t('You’re a member.','你已是会员。')}</T>}
    {web?<T raw>{t('Trip passes are sold in the Android app.','旅行通行证在安卓应用中出售。')}</T>:
      !member&&!owned.length&&!offers.length&&!message?<T raw>{loading?t('Checking options…','正在查看可选方案…'):t('Membership is coming soon. No payment is needed.','会员服务即将开放，暂不收款。')}</T>:null}
    {!!offers.length&&<>
      {member&&<T raw kind="small">{t('Overlapping days count only once.','重叠的日期只计算一次。')}</T>}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Membership options','会员选项')}>
        {offers.map((item,index)=>{
          const detail=item.type==='pass'?item.duration:item.renewal;
          const renewal=item.type==='pass'?t('Ends by itself. No renewal.','到期自动结束，不会续订。'):
            t('Renews automatically until you cancel in Google Play.','订阅将自动续订，可随时在 Google Play 取消。');
          const checked=selected===index;
          return <Pressable key={item.type+':'+item.product+':'+index} accessibilityRole="radio"
            accessibilityLabel={[item.name,item.price,detail,includes,renewal].filter(Boolean).join(' · ')}
            accessibilityState={{checked,disabled:busy}} aria-checked={checked} disabled={busy}
            onPress={()=>{choose(index);edit(undefined);enter('');say('')}} style={{minHeight:44,minWidth:44,paddingVertical:12,gap:4,borderBottomWidth:1,borderColor:palette.separator}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
              <T raw kind="card" style={{flex:1,minWidth:0}}>{item.name}</T>
              {checked?<Icon name="done"/>:<View style={{width:18,height:18,borderRadius:radius.round,borderWidth:1,borderColor:palette.accent}}/>}
            </View>
            <T raw>{item.price}</T>
            {!!detail&&<T raw kind="small">{detail}</T>}
            <T raw kind="small">{includes}</T>
            <T raw kind="small">{renewal}</T>
          </Pressable>;
        })}
      </View>
      {offer?.type==='pass'&&today&&latest&&<>
        <Button mode="plain" disabled={busy} onPress={()=>edit(editing?undefined:'new')}>
          {date?t('Starts on ','生效日期 · ')+date:t('Starts today · Change','今天生效 · 更改')}</Button>
        {editing==='new'?dateField:!!suggestion&&!date&&
          <Button mode="soft" disabled={busy} onPress={()=>enter(suggestion)}>{t('Use trip start · ','按行程开始日 · ')+suggestion}</Button>}
      </>}
      {offer&&<Button style={stretch} disabled={busy||!valid} onPress={()=>void run(offer)}>{offer.type==='pass'?t('Get pass','购买通行证'):t('Join','开通会员')}</Button>}
    </>}
    {!!message&&<View accessibilityLiveRegion="polite"><T raw>{message}</T></View>}
    {catalogue&&<Button mode="soft" style={stretch} disabled={busy} onPress={()=>void run('restore')}>{t('Restore purchases','恢复购买')}</Button>}
    <View testID={web?'atlas-web-membership':'atlas-device-membership'} style={common.wrap}>
      <Button mode="plain" onPress={()=>show(!terms)}>{t('Terms','条款')}</Button>
      <Button mode="plain" onPress={()=>void openLink(infoLink(privacyURL,lang)).catch(()=>say(t('Couldn’t open Privacy.','无法打开隐私页面。')))}>{t('Privacy','隐私')}</Button>
    </View>
    {terms&&<T raw kind="small">{t('Membership is for one account. Daily fair use limits apply. Pass dates use China time. You can change a future start until the pass begins. Cancel subscriptions in Google Play before renewal. Deleting your account does not cancel a subscription.','会员仅限一个账号使用，适用每日合理使用限制。通行证按中国时间计算，生效前可更改日期。请在续订前到 Google Play 取消订阅，删除账号不会取消订阅。')}</T>}
  </Sheet>;
}
