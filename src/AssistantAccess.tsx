import {displayDate} from './dateText';
import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Platform,Pressable,TextInput,View,type LayoutChangeEvent} from 'react-native';
import type {AppleProof} from '../modules/atlas-apple-sign-in';
import {Button,common,palette,radius,T} from './ui';
import {useLanguage} from './language';
import {challenge,googleWebClient,useAccount} from './account';
import {useHelperStatus,type Status} from './helperStatus';
import {googleScript,nativeApple,nativeGoogle} from './identityBridge';
import {Membership} from './Membership';
import {store} from './billing';
import {chinaDay,passLine} from './passDates';
import {ConsentSetting} from './HelperConsent';

export const signInPause=(zh:boolean)=>zh?'登录已暂停。本机上的行程是安全的。':'Sign-in is paused. Your trips on this device are safe.';

export const signInRetry=(zh:boolean)=>zh?'登录未完成，请重试。':'Couldn’t sign in. Try again.';

export function useMethods(status?:Status){
  const [web,set]=useState<string>();
  const google=!!status?.signIn.google;
  useEffect(()=>{
    let live=true;
    set(undefined);
    // Both clients use the public web audience already exposed by the server.
    // Never contact Google here. A native availability check stays on device.
    if(google&&(Platform.OS==='web'||(Platform.OS==='android'&&nativeGoogle.isAvailable())))
      void googleWebClient().then(id=>{if(live)set(id)}).catch(()=>{});
    return ()=>{live=false};
  },[google]);
  const apple=Platform.OS==='ios'&&!!status?.signIn.apple&&!!nativeApple?.available;
  // Never offer Google on iPhone without its equal, private alternative.
  const iosGoogle=apple&&google&&web!==''&&!!nativeApple?.googleAvailable();
  return {email:!!status?.signIn.email,apple,
    google:Platform.OS==='ios'?iosGoogle:google&&!!web,web,unavailable:()=>set(Platform.OS==='ios'?'':undefined)};
}
export const canSignIn=(methods:ReturnType<typeof useMethods>)=>methods.email||methods.google||methods.apple;

export function KeepSignedIn({checked,onChange,disabled=false}:{checked:boolean;onChange:()=>void;disabled?:boolean}){
  const label=useLanguage()==='zh'?'在此设备上保持登录':'Keep me signed in on this device';
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={checked} accessibilityState={{checked,disabled}}
    disabled={disabled} onPress={onChange} style={[common.row,{minHeight:44,opacity:disabled ? .45 : 1}]}>
    <T raw kind="label" style={{flex:1}}>{label}</T>
    <View style={{borderRadius:radius.round,width:44,padding:3,backgroundColor:checked?palette.accentFill:palette.control,
      alignItems:checked?'flex-end':'flex-start'}}>
      <View style={{borderRadius:radius.round,width:20,height:20,backgroundColor:palette.onAccent}}/>
    </View>
  </Pressable>;
}

type Method='google'|'email'|'apple';
export function VerifiedMethods({methods,onDone}:{methods:ReturnType<typeof useMethods>;onDone:()=>void}){
  const lang=useLanguage(),zh=lang==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const {snapshot}=useAccount();
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[keep,remember]=useState(Platform.OS!=='web');
  const [error,say]=useState(''),[busy,wait]=useState(false),[method,pick]=useState<Method>();
  const proof=useRef<Awaited<ReturnType<typeof challenge>>|undefined>(undefined);
  const current=useRef(0);
  const google=useRef<React.ComponentRef<typeof View>>(null);
  const opening=useRef(false),submitting=useRef(false);
  const [buttonHeight,sizeButton]=useState(46);
  const measure=({nativeEvent:{layout}}:LayoutChangeEvent)=>sizeButton(h=>Math.max(h,Math.ceil(layout.height)));
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const slow=methods.email?t('Google is taking a while. Try email instead.','Google 响应较慢，建议用邮箱登录。'):
    t('Google is taking a while. Try again later.','Google 响应较慢，请稍后再试。');
  useEffect(()=>()=>{current.current++;clearTimeout(timer.current);if(opening.current)void nativeApple?.cancel?.()},[]);
  function reset(){
    current.current++;clearTimeout(timer.current);
    if(opening.current)void nativeApple?.cancel?.();
    opening.current=submitting.current=false;
    pick(undefined);proof.current=undefined;setCode('');say('');wait(false);
  }
  const mismatch=t('That code didn’t match. Check it or request a new one.','验证码不对，请核对或重新获取。');
  function failure(e:unknown,verifyingCode=false){
    const reason=e instanceof Error?e.message:'';
    if(verifyingCode&&(reason==='401'||reason==='400')){
      say(mismatch);
      if(Platform.OS==='ios')AccessibilityInfo.announceForAccessibility(mismatch);
      return;
    }
    say(reason==='sign_in_paused'?signInPause(zh):snapshot&&reason==='409'?t('That sign-in is already linked. Try another one.','此登录方式已关联账号，请换一个。'):
      reason==='429'?t('Too many attempts. Try again later.','尝试次数过多，请稍后再试。'):
      signInRetry(zh));
  }
  async function finish(value:string|AppleProof,id:number,provider:Method='email'){
    if(id!==current.current||!proof.current||submitting.current)return;
    submitting.current=true;clearTimeout(timer.current);
    say('');wait(true);
    try{
      await proof.current(value,keep);
      if(current.current===id){reset();onDone()}
    }catch(e){
      if(current.current!==id)return;
      if(provider!=='email')reset();
      submitting.current=false;wait(false);
      if(provider==='google'&&e instanceof Error&&e.message==='401')
        say(t('Couldn’t verify this Google sign-in. Try again.','未能验证 Google 登录，请重试。'));
      else failure(e,provider==='email');
    }
  }
  async function start(provider:Method){
    if(busy||opening.current||submitting.current)return;
    opening.current=true;
    const id=++current.current;
    if(provider==='google')timer.current=setTimeout(()=>{
      if(current.current===id&&!submitting.current)say(slow);
    },8000);
    say('');wait(true);pick(provider);proof.current=undefined;setCode('');
    try{
      const complete=await challenge(provider,lang,provider==='email'?email.trim():undefined);
      if(id!==current.current)return;
      proof.current=complete;
      if(provider==='email')return;
      if(provider==='apple'){
        if(!nativeApple?.available)throw Error('unavailable');
        const credential=await nativeApple.signIn(complete.nonce);
        if(id!==current.current)return;
        if(!credential){reset();return}
        await finish(credential,id,provider);return;
      }
      if(Platform.OS!=='ios'&&!methods.web)throw Error('unavailable');
      if(Platform.OS==='web'){
        const api=await googleScript();
        if(id!==current.current)return;
        if(!google.current)throw Error('unavailable');
        api.initialize({client_id:methods.web!,nonce:complete.nonce,auto_select:false,ux_mode:'popup',callback:r=>{
          if(typeof r.credential==='string'&&r.credential)void finish(r.credential,id,provider);
        }});
        api.renderButton(google.current as unknown as HTMLElement,{type:'standard',size:'large',locale:zh?'zh_CN':'en'});
        return;
      }
      const result=Platform.OS==='ios'?await nativeApple!.google(complete.nonce):await nativeGoogle.signIn(methods.web!,complete.nonce);
      if(id!==current.current)return;
      if(result.status==='token'){await finish(result.token,id,provider);return}
      reset();
      if(result.status==='unavailable')methods.unavailable();
      if(result.status!=='cancelled')say(methods.email?t('Google is unavailable. Try email instead.','Google 暂不可用，请用邮箱登录。'):
        t('Google is unavailable. Try again later.','Google 暂不可用，请稍后再试。'));
    }catch(e){
      if(current.current!==id)return;
      const connecting=provider==='google'&&!!proof.current;
      reset();
      if(connecting)say(slow);else failure(e);
    }finally{
      if(id===current.current){opening.current=false;if(!submitting.current)wait(false)}
    }
  }
  const choice={flex:1,alignSelf:'stretch' as const,paddingHorizontal:8};
  const address=t('Email address','电子邮箱'),pin=t('Six-digit code','六位验证码');
  const AppleButton=methods.apple&&nativeApple?.Button;
  const margin=Math.ceil(buttonHeight/10);
  const emailField=methods.email&&<TextInput accessibilityLabel={address} autoCapitalize="none" autoComplete="email" keyboardType="email-address"
    autoCorrect={false} style={common.input} placeholder={address} value={email} onChangeText={setEmail} maxLength={254}/>;
  const emailDisabled=busy||!/^\S+@\S+\.\S+$/.test(email.trim());
  return <View style={{gap:12}}>
    {snapshot&&!AppleButton&&<T raw kind="small">{t('Link a sign-in to this account. Your trips stay here.','关联登录方式，保留当前账号和行程。')}</T>}
    {!method&&(AppleButton?<View style={{padding:margin,gap:Math.max(12,margin)}}>
      <AppleButton label={t('Continue with Apple','使用 Apple 登录')} enabled={!busy} onSignIn={()=>void start('apple')}
        style={{height:buttonHeight,minWidth:140,alignSelf:'stretch'}}/>
      {methods.google&&<View onLayout={measure}>
        <Button mode="outline" style={{alignSelf:'stretch'}} disabled={busy} onPress={()=>void start('google')}>{t('Continue with Google','使用 Google 登录')}</Button>
      </View>}
      {snapshot&&<T raw kind="small">{t('Link a sign-in to this account. Your trips stay here.','关联登录方式，保留当前账号和行程。')}</T>}
      {emailField}
      {methods.email&&<View onLayout={measure}>
        <Button mode="outline" style={{alignSelf:'stretch'}} disabled={emailDisabled} onPress={()=>void start('email')}>{t('Send email code','发送邮箱验证码')}</Button>
      </View>}
    </View>:<>
      {emailField}
      <View style={[common.row,{alignItems:'stretch',gap:8}]}>
        {methods.email&&<Button style={choice} disabled={emailDisabled}
          onPress={()=>void start('email')}>{t('Send email code','发送邮箱验证码')}</Button>}
        {methods.google&&<Button style={choice} disabled={busy} mode={methods.email?'soft':'primary'}
          onPress={()=>void start('google')}>{t('Continue with Google','使用 Google 登录')}</Button>}
      </View>
    </>)}
    {method==='google'&&Platform.OS==='web'&&<View ref={google} style={{minHeight:44,alignItems:'center'}}/>}
    {method==='email'&&proof.current&&<>
      <T raw kind="small">{t('Check your email. The code lasts 10 minutes.','请查看邮箱，验证码 10 分钟内有效。')}</T>
      <TextInput accessibilityLabel={pin} placeholder={pin} value={code} style={common.input} keyboardType="number-pad" autoComplete="one-time-code"
        maxLength={6} onChangeText={v=>{if(error===mismatch)say('');setCode(v.replace(/\D/g,''))}}/>
      {error===mismatch&&<View accessibilityRole="alert" accessibilityLiveRegion="assertive"><T raw kind="small" style={{color:palette.warning}}>{error}</T></View>}
      <Button disabled={busy||code.length!==6} onPress={()=>void finish(code,current.current)}>{snapshot?t('Link account','关联账号'):t('Sign in','登录')}</Button>
      <Button disabled={busy} mode="plain" onPress={()=>void start('email')}>{t('Send another code','重新发送验证码')}</Button>
    </>}
    {Platform.OS==='web'&&!snapshot&&!method&&<KeepSignedIn checked={keep} disabled={busy} onChange={()=>remember(!keep)}/>}
    {!!error&&error!==mismatch&&<View accessibilityLiveRegion="polite"><T raw kind="small">{error}</T></View>}
    {!!method&&<Button mode="plain" onPress={reset} disabled={method==='google'?submitting.current:busy}>
      {method==='google'&&methods.email?t('Use email instead','改用邮箱登录'):t('Cancel','取消')}</Button>}
  </View>;
}

export function AssistantAccess({onDone,create,settings=false,tripStart,manageSubscription}:{manageSubscription?:React.ReactNode;onDone?:()=>void;create?:React.ReactNode;settings?:boolean;tripStart?:string}){
  const {status,refresh,lost,retrySignIn,providers}=useHelperStatus(),methods=useMethods(status);
  const [sheet,open]=useState(false),[done,linked]=useState(false);
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const hidden=providers?.helper.length===0;
  const billing=status?.billing??status?.playBilling;
  const [manageFailed,failed]=useState(false);
  const paused=status?.signInPaused===true;
  const noQuestions=hidden||providers?.questionsClosed===true||Platform.OS==='web'&&(!status?.enabled||!canSignIn(methods)&&!status.identityVerified);
  const consent=<ConsentSetting hidden={noQuestions} offline={noQuestions&&!providers?.text.length&&!providers?.photo.length}/>;
  const notice=retrySignIn||lost?<View accessibilityLiveRegion="polite">
    <T raw>{retrySignIn?signInRetry(zh):t('Couldn’t reach the account service.','无法连接账号服务。')}</T>
    <Button mode="plain" onPress={()=>void refresh()}>{t('Try again','重试')}</Button>
  </View>:paused&&<T raw>{signInPause(zh)}</T>;
  if(settings)return <>
    {notice}
    {methods.apple&&status&&!paused&&!status.identityVerified&&<VerifiedMethods methods={methods} onDone={()=>{linked(true);void refresh()}}/>}
    {consent}
    {status?.playSubscription&&manageSubscription}
    {status?.appleSubscription&&(Platform.OS==='ios'&&store.apple?
      <Button mode="row" onPress={()=>{failed(false);void store.apple!.manage().then(()=>refresh()).catch(()=>failed(true))}}>
        {t('Manage App Store subscriptions','管理 App Store 订阅')}</Button>:
      <T raw>{t('Manage this subscription in your Apple Account settings.','请在 Apple 账户设置中管理这项订阅。')}</T>)}
    {manageFailed&&<T raw>{t('Open Subscriptions in your Apple Account settings.','请打开 Apple 账户设置中的“订阅”。')}</T>}
    {status?.identityVerified&&(!noQuestions&&status.enabled&&billing||Platform.OS==='ios'&&billing||status.member||!!status.passes?.length)&&<>
      <Button mode="soft" onPress={()=>open(true)}>{status.member?t('Your membership','我的会员'):t('Membership','会员')}</Button>
      {status.passes?.length?<T raw kind="small">{passLine(status.passes[0]!,zh)}</T>:status.member&&status.memberUntil!==null&&<T raw kind="small">{t('Member through ','会员有效期至 ')+displayDate(chinaDay(status.memberUntil),zh?'zh':'en')}</T>}
      {sheet&&<Membership appStoreURL={status.appStoreURL} appleSubscription={status.appleSubscription} dailyQuestionLimit={status.dailyQuestionLimit} configured={billing} playPasses={status.playPasses} manageOnly={noQuestions||!status.enabled||!billing} member={status.member} passes={status.passes} tripStart={tripStart} onRefresh={refresh} onClose={()=>open(false)}/>}
    </>}
    {done&&<T raw>{t('Sign-in linked.','登录方式已关联。')}</T>}
    {!methods.apple&&status&&!paused&&!status.identityVerified&&canSignIn(methods)&&<VerifiedMethods methods={methods} onDone={()=>{linked(true);void refresh()}}/>}
  </>;
  return <>
    {notice}
    {!paused&&canSignIn(methods)&&<VerifiedMethods methods={methods} onDone={()=>onDone?.()}/>}
    {status&&!paused&&!Object.values(status.signIn).some(Boolean)&&create}
    {Platform.OS==='web'&&status&&!paused&&!canSignIn(methods)&&Object.values(status.signIn).some(Boolean)&&
      <T raw kind="small">{t('Use your saved key or continue without an account.','可用保存的密钥登录，也可不登录继续使用。')}</T>}
    {consent}
  </>;
}
