import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,TextInput,View} from 'react-native';
import {Button,common,palette,radius,T} from './ui';
import {useLanguage} from './language';
import {challenge,googleWebClient,useAccount} from './account';
import {useHelperStatus,type Status} from './helperStatus';
import {googleScript,nativeApple,nativeGoogle} from './identityBridge';
import {Membership} from './Membership';
import {ConsentSetting} from './HelperConsent';

export function useMethods(status?:Status){
  const [web,set]=useState<string>();
  const google=!!status?.signIn.google;
  useEffect(()=>{
    let live=true;
    if(google&&Platform.OS==='web')void googleWebClient().then(id=>{if(live)set(id)}).catch(()=>{});
    return ()=>{live=false};
  },[google]);
  return {email:!!status?.signIn.email,apple:!!status?.signIn.apple&&nativeApple.available,
    google:google&&(Platform.OS==='web'?!!web:nativeGoogle.available),web};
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
  useEffect(()=>()=>{current.current++},[]);
  const reset=()=>{current.current++;pick(undefined);proof.current=undefined;setCode('');say('');wait(false)};
  function failure(e:unknown){
    const reason=e instanceof Error?e.message:'';
    say(reason==='409'?t('That sign-in is already linked. Try another one.','此登录方式已关联账号，请换一个。'):
      reason==='429'?t('Too many attempts. Try again later.','尝试次数过多，请稍后再试。'):
      reason==='401'||reason==='400'?t('Check the code or request a new one.','请核对验证码或重新获取。'):
      t('Couldn’t sign in. Try again.','登录未完成，请重试。'));
  }
  async function finish(value:string,id:number){
    if(id!==current.current||!proof.current)return;
    say('');wait(true);
    try{await proof.current(value,keep);if(current.current===id)onDone()}
    catch(e){if(current.current===id)failure(e)}
    finally{if(current.current===id)wait(false)}
  }
  async function start(provider:Method){
    if(busy)return;
    const id=++current.current;
    say('');wait(true);pick(provider);proof.current=undefined;setCode('');
    try{
      const complete=await challenge(provider,lang,provider==='email'?email.trim():undefined);
      if(id!==current.current)return;
      proof.current=complete;
      if(provider==='email')return;
      if(provider==='google'&&Platform.OS==='web'){
        const api=await googleScript();
        if(id!==current.current||!google.current||!methods.web)return;
        api.initialize({client_id:methods.web,nonce:complete.nonce,callback:r=>{
          if(r.credential)void finish(r.credential,id);
        }});
        api.renderButton(google.current as unknown as HTMLElement,{type:'standard',size:'large',locale:zh?'zh_CN':'en'});
      }else await finish(await (provider==='apple'?nativeApple:nativeGoogle).signIn(complete.nonce),id);
    }catch(e){if(current.current===id){failure(e);pick(undefined)}}
    finally{if(id===current.current)wait(false)}
  }
  const address=t('Email address','电子邮箱'),pin=t('Six-digit code','六位验证码');
  return <View style={{gap:12}}>
    {snapshot&&<T raw kind="small">{t('Link a sign-in to this account. Your trips stay here.','关联登录方式，保留当前账号和行程。')}</T>}
    {!method&&<>
      {methods.email&&<><TextInput accessibilityLabel={address} autoCapitalize="none" autoComplete="email" keyboardType="email-address"
        autoCorrect={false} style={common.input} placeholder={address} value={email} onChangeText={setEmail} maxLength={254}/>
        <Button disabled={busy||!/^\S+@\S+\.\S+$/.test(email.trim())} onPress={()=>void start('email')}>{t('Send email code','发送邮箱验证码')}</Button></>}
      {methods.google&&<Button mode={methods.email?'soft':'primary'} onPress={()=>void start('google')}>{t('Continue with Google','使用 Google 登录')}</Button>}
      {methods.apple&&<Button mode="soft" onPress={()=>void start('apple')}>{t('Continue with Apple','使用 Apple 登录')}</Button>}
    </>}
    {method==='google'&&<View ref={google} style={{minHeight:44}}/>}
    {method==='email'&&proof.current&&<>
      <T raw kind="small">{t('Check ','请查看邮箱 ')+email.trim()+t('. The code lasts 10 minutes.','，验证码 10 分钟内有效。')}</T>
      <TextInput accessibilityLabel={pin} placeholder={pin} value={code} style={common.input} keyboardType="number-pad" autoComplete="one-time-code"
        maxLength={6} onChangeText={v=>setCode(v.replace(/\D/g,''))}/>
      <Button disabled={busy||code.length!==6} onPress={()=>void finish(code,current.current)}>{snapshot?t('Link account','关联账号'):t('Sign in','登录')}</Button>
      <Button disabled={busy} mode="plain" onPress={()=>void start('email')}>{t('Send another code','重新发送验证码')}</Button>
    </>}
    {Platform.OS==='web'&&!snapshot&&!method&&<KeepSignedIn checked={keep} disabled={busy} onChange={()=>remember(!keep)}/>}
    {!!method&&<Button mode="plain" onPress={reset} disabled={busy}>Cancel</Button>}
    {!!error&&<View accessibilityLiveRegion="polite"><T raw>{error}</T></View>}
  </View>;
}

export function AssistantAccess({onDone,create,settings=false}:{onDone?:()=>void;create?:React.ReactNode;settings?:boolean}){
  const {status,refresh,lost}=useHelperStatus(),methods=useMethods(status);
  const [sheet,open]=useState(false),[done,linked]=useState(false);
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  if(settings)return <>
    <ConsentSetting/>
    {status?.identityVerified&&<>
      <Button mode="soft" onPress={()=>open(true)}>{status.member?t('Your membership','我的会员'):t('Membership','会员')}</Button>
      {status.member&&status.memberUntil!==null&&<T raw kind="small">{t('Member through ','会员有效期至 ')+new Date(status.memberUntil).toLocaleDateString(zh?'zh-CN':'en')}</T>}
      {sheet&&<Membership member={status.member} onRefresh={refresh} onClose={()=>open(false)}/>}
    </>}
    {done&&<T raw>{t('Sign-in linked.','登录方式已关联。')}</T>}
    {status&&!status.identityVerified&&canSignIn(methods)&&<VerifiedMethods methods={methods} onDone={()=>{linked(true);void refresh()}}/>}
  </>;
  return <>
    {canSignIn(methods)&&<VerifiedMethods methods={methods} onDone={()=>onDone?.()}/>}
    {status&&!Object.values(status.signIn).some(Boolean)&&create}
    {lost&&<Button mode="plain" onPress={()=>void refresh()}>{t('Try again','重试')}</Button>}
    <ConsentSetting/>
  </>;
}
