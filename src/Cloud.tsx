import {displayDate} from './dateText';
import {readRegionalCode} from './teamRoute';
import {regionFragment} from './regionStore';
import {regionalGuide,regionalDays,type RegionalPreferences} from './regionPlan';
import {OfflineConsentSetting} from './HelperConsent';
import {AssistantAccess,KeepSignedIn,signInPause,signInRetry} from './AssistantAccess';
import {useState,useEffect} from 'react';
import {SharedReview,SharedTitle,TimeChoice} from './SharedReview';
import {Image,Platform,TextInput,View} from 'react-native';
import {Button,Chip,common,Icon,Panel,T,palette} from './ui';
import {useLanguage} from './language';
import {readSharedTrip,tripCode} from './transfer';
import {hostedKnows} from './hosted';
import {cities,type Place} from './catalog';
import {tripRoute,type Trip} from './planner';
import {myKey,remember,reviewDeletion,signOut,signOutAll,syncAction,useAccount,validKey} from './account';
import {openLink} from './externalLink';

type Props={backup?:React.ReactNode;regional?:RegionalPreferences;onRegional:(plan:RegionalPreferences)=>void;expanded?:boolean;trip?:Trip;catalog:Place[];onImport:(t:Trip)=>void;onCopy:(s:string)=>void;onDone?:()=>void};
export function Cloud({backup,trip,catalog,onImport,regional,onRegional,onCopy,expanded,onDone}:Props){
 const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
 const {snapshot:state,expired,remembered,restoring,offline,storageError,temporary}=useAccount();
 const [show,expand]=useState(!!expanded),[typed,input]=useState(''),[revealed,reveal]=useState(false);
 const [keep,setKeep]=useState(Platform.OS!=='web'),[created,isNew]=useState(false);
 const [section,pick]=useState<'main'|'key'|'login'|'team'|'settings'>('main');
 const [invitation,invite]=useState(''),[busy,wait]=useState(false),[message,say]=useState(''),[confirm,ask]=useState('');
 const [billing,setBilling]=useState<Awaited<ReturnType<typeof reviewDeletion>>>({subscription:false,pass:false});
 const [removeApple,showApple]=useState(false);
 const [signInDetails,setSignInDetails]=useState(false),[signOutFailed,setSignOutFailed]=useState(false);
 const localAfterSignOut=t('Trips, bookings, notes and unsynced changes stay on this device.','行程、预订、备注和未同步的更改会保留在本机。');
 const remote=state?.code?readSharedTrip(state.code,catalog):undefined;
 const sharedRegion=readRegionalCode(state?.code);
 const regionalLabel=(plan:RegionalPreferences)=>{
   const r=regionalGuide(plan.id).region;
   return (zh?r.chinese:r.name)+' · '+displayDate(plan.start,zh?'zh':'en')+' · '+regionalDays(plan).length+t(' days',' 天');
 };
 const [timing,setTiming]=useState(false);
 const local=regional?regionFragment(regional):trip?tripCode(trip,timing):undefined;
 const incoming=sharedRegion??remote;
 useEffect(()=>{ask('')},[state?.revision,state?.room,local]);
 useEffect(()=>{setTiming(false)},[state?.room,trip,regional]);
 const label=(v:Trip)=>tripRoute(v.preferences).map(id=>zh?cities[id].chinese:cities[id].name).join(' → ')+' · '+displayDate(v.preferences.start,zh?'zh':'en')+' · '+v.days.length+t('d',' 天');
 const reset=()=>{setTiming(false);input('');invite('');ask('');say('');setSignInDetails(false);setSignOutFailed(false);reveal(false);isNew(false);setKeep(Platform.OS!=='web');pick('main')};
 async function run(action:string){
   if(busy)return;
   if(action==='push'&&!regional&&trip&&!hostedKnows(trip.preferences.cities,state?.catalogVersion)){
     ask('');say(t('Team sharing does not cover one of these cities yet. Use Transfer itinerary to send this trip to a companion.','团队共享暂不支持行程中的部分城市。可用“迁移行程”把这趟行程发给旅伴。'));return;
   }
   if(['push','revoke','join','leave'].includes(action)&&confirm!==action){ask(action);return}
   const review=action==='delete'&&confirm!=='delete';
   ask('');say('');showApple(false);setSignOutFailed(false);setSignInDetails(false);wait(true);
   try{
     if(action==='out'){
       reset();say(t('Signed out. ','已退出登录。')+localAfterSignOut);
       await signOut(()=>say(t('Signed out on this device. ','已在本机退出登录。')+localAfterSignOut+
         t(' You may stay signed in for up to 30 days. When online, sign in again and choose “Sign out on all devices”.','登录可能仍然有效，最长 30 天。联网后请重新登录，选择“在所有设备上退出登录”。')));
       return;
     }
     if(action==='all'){
       try{await signOutAll();reset();say(t('Signed out on all devices. ','已在所有设备上退出登录。')+localAfterSignOut)}
       catch{setSignOutFailed(true);say(t('Couldn’t sign out on all devices. Check your connection and try again.','未能在所有设备上退出登录，请联网后重试。'))}
       return;
     }
     if(review){setBilling(await reviewDeletion());ask('delete');return}
     const result=await syncAction(action,typed.trim(),action==='push'?local:undefined,keep||remembered);
     if(action==='delete'){reset();showApple(result==='removeAppleAccess');say(t('Account and shared trip deleted. Local trips remain.','已删除账号和你创建的共享行程。本机行程仍保留。'));return}
     if(action==='invite'){invite(result||'');return}
     input('');invite('');reveal(false);
     if(action==='create'){isNew(true);pick('key');return}
     if(action==='push')say(t('Shared trip saved.','共享行程已保存。'));
     if(action==='read'&&state)say(t('Up to date.','已更新。'));
     if(action==='join'||action==='leave'||action==='revoke'){say(t('Team updated.','团队已更新。'));pick('main')}
     if(section==='login')pick('main');
   }catch(e){
     const code=e instanceof Error?e.message:'';
     if(code==='401'){reset();if(state)return}
     say(code==='sign_in_paused'?signInPause(zh):code==='sign_in_retry'?signInRetry(zh):code==='429'?t('Too many requests. Try again later.','请求过多，请稍后再试。'):code==='409'?t('A companion changed this trip. Refresh and review the new version first.','旅伴已修改共享行程，请刷新核对。'):code==='401'?t('Invalid key or deleted account. Check your sign-in key.','密钥无效或账号已删除，请检查登录密钥。'):code==='400'?t('Check the key or ask for a fresh invitation.','请核对密钥或获取新邀请。'):t('Connection interrupted. Refresh to check the result.','连接中断，请刷新核实操作结果。'));
   }finally{wait(false)}
 }
 const action=(id:string,title:string,mode:'primary'|'soft'|'plain'|'outline'|'row'='soft',disabled=false)=><Button disabled={busy||disabled} mode={mode} onPress={()=>void run(id)}>{confirm===id?t('Confirm · ','确认 · ')+title:title}</Button>;
 const privateKey=(join:boolean)=>{
   const hint=join?t('Invitation code','邀请口令'):t('Sign-in key','登录密钥');
   return <TextInput editable={!busy} accessibilityLabel={hint} autoComplete="off" autoCapitalize="none" autoCorrect={false} maxLength={72} secureTextEntry style={common.input} value={typed} onChangeText={v=>{input(v);ask('')}} placeholder={hint}/>;
 };
 const rememberControl=Platform.OS==='web'&&(temporary?
   <KeepSignedIn checked={remembered} disabled={busy} onChange={()=>void remember(!remembered)}/>:
   <Chip label={t('Remember in this tab','在此标签页记住登录')} selected={state?remembered:keep} disabled={busy}
     onPress={()=>state?void remember(!remembered):setKeep(!keep)} />);
 const manage=Platform.OS==='ios'?null:<Button mode="row" icon="external" onPress={()=>void openLink('https://play.google.com/store/account/subscriptions')
   .catch(()=>say(t('Open Subscriptions in Google Play to manage or cancel.','请到 Google Play 的“订阅”中管理或取消订阅。')))}>
   {t('Manage Google Play subscriptions','管理 Google Play 订阅')}</Button>;
 const sessions=<>
   <Button mode="row" icon={signInDetails?'down':'chevron'} onPress={()=>setSignInDetails(!signInDetails)}>
     {signInDetails?t('Hide sign-in details','收起登录说明'):t('Sign-in details','登录说明')}
   </Button>
   {signInDetails&&<>
     <T raw kind="small">{temporary?t('This sign-in lasts up to 30 days.','本次登录最长有效期为 30 天。'):
       t('Your sign-in key is permanent. Keep a copy even after you sign out.','登录密钥永久有效，退出登录后仍可使用。请妥善备份。')}</T>
     <T raw kind="small">{localAfterSignOut}</T>
   </>}
   {(offline||signOutFailed)&&<T raw kind="small">{t('You may stay signed in for up to 30 days. Sign out on all devices when online.','登录可能仍然有效，最长 30 天。联网后请在所有设备上退出登录。')}</T>}
   {action('out',t('Sign out','退出登录'),'soft')}
   {action('all',t('Sign out on all devices','在所有设备上退出登录'),'row')}
 </>;
 const saveKey=<>
    <T raw kind="card">{created?t('Save your sign-in key','请保存登录密钥'):t('Sign-in key','登录密钥')}</T>
    {created&&<View style={[common.row,{backgroundColor:palette.pale,borderRadius:16,padding:12}]}>
           <Icon name="lock" size={18} color={palette.soft}/>
           <T raw kind="small" style={{flex:1,color:palette.soft}}>{t('Save your sign-in key. It’s the only way back into this account.','请保存登录密钥。这是唯一的登录凭证，丢失后无法找回。')}</T>
         </View>}
    <T raw kind="small">{t('Save it in a password manager. Anyone with this key can access your account. It cannot be recovered. Send a one-use invite to companions.','请存入密码管理器。持有此密钥即可登录你的账号，丢失无法找回。请向旅伴发送一次性邀请。')}</T>
    {revealed&&<T raw selectable>{myKey()}</T>}
    <View style={common.wrap}>
      <Button icon="copy" onPress={()=>onCopy(myKey())}>{t('Copy sign-in key','复制登录密钥')}</Button>
      <Button mode="plain" onPress={()=>reveal(!revealed)}>{revealed?t('Hide key','隐藏密钥'):t('Show key','显示密钥')}</Button>
    </View>
    {rememberControl}
    <Button mode="soft" onPress={()=>{reset();if(created)onDone?.()}}>{created?t('I saved my key','已保存密钥'):t('Done','完成')}</Button>
 </>;
 return <Panel>
   {!expanded&&<Button mode="plain" icon="people" onPress={()=>expand(!show)}>{t('Team sync','旅伴同步')}</Button>}
   {show&&<>
     {!!message&&<View accessibilityLiveRegion="polite"><T raw>{message}</T></View>}
     {removeApple&&!state&&<>
       <T raw>{t('In Apple Account settings, open Sign in with Apple. If China Atlas is listed, remove it.','在 Apple 账户设置中打开“通过 Apple 登录”。如果列表中有 China Atlas，请将其移除。')}</T>
       <Button mode="row" icon="external" onPress={()=>void openLink('https://support.apple.com/en-us/102571')
         .catch(()=>say(t('Open Apple Account settings to remove access.','请打开 Apple 账户设置移除授权。')))}>
         {t('How to remove Apple access','如何移除 Apple 授权')}</Button>
     </>}
     {restoring?<T raw>{t('Restoring your account…','正在恢复登录…')}</T>:offline?<>
       <T raw>{t('No connection. Your sign-in is still on this device.','暂无网络，登录信息仍在本机。')}</T>
       {action('read',t('Try again','重试'))}<OfflineConsentSetting/>{sessions}
     </>:!state?<>
       {expired&&<T raw kind="small">{t('Sign in again. Your trips are saved on this device.','请重新登录。行程仍保存在本机。')}</T>}
       {Platform.OS!=='ios'&&<View style={[common.row,{gap:12}]}>
         <Image source={require('../assets/mark.png')} style={{width:49,height:49,borderRadius:16}}/>
         <View style={{flex:1,gap:3}}>
           <T raw kind="small">{t('China Atlas account','China Atlas 账号')}</T>
         </View>
       </View>}
       {section==='login'?<>
         <T raw kind="small">{t('Paste the 64-character key saved when you created your account.','请粘贴创建账号时保存的 64 位密钥。')}</T>
         {privateKey(false)}{rememberControl}
         <View style={common.wrap}>{action('read',t('Sign in','登录'),'primary',!validKey(typed.trim()))}<Button disabled={busy} mode="plain" onPress={reset}>Cancel</Button></View>
       </>:<>
         <AssistantAccess onDone={onDone} create={action('create',t('Create anonymous account','创建匿名账号'),'primary')}/>
         <View style={common.wrap}>
           <Button mode="soft" disabled={busy} onPress={()=>{reset();pick('login')}}>{t('Sign in with key','用密钥登录')}</Button>
         </View>
       </>}
     </>:section==='key'&&!temporary?saveKey:<>
       <View style={common.wrap}>
         <Icon name="done" color={palette.success}/><T raw kind="card">{t('Signed in','已登录')}</T>
         <View style={{flex:1}}/>
         <Button mode="plain" disabled={busy} icon="settings" onPress={()=>{reset();if(section!=='settings')pick('settings')}}>{section==='settings'?t('Done','完成'):t('Settings','设置')}</Button>
       </View>
       {section==='settings'?<>
         {Platform.OS!=='ios'&&backup}
         <AssistantAccess settings manageSubscription={confirm==='delete'?null:manage} tripStart={regional?.start??trip?.preferences.start}/>
         {Platform.OS==='ios'&&backup}
         {!temporary&&<Button mode="soft" icon="lock" onPress={()=>pick('key')}>{t('Back up sign-in key','备份登录密钥')}</Button>}
         {rememberControl}
         {sessions}
         {confirm==='delete'&&<View accessibilityLiveRegion="polite" style={{gap:8}}>
           <T raw>{t('Deletion removes your account, personal backups and the shared trip you own, including team access. Other people’s saved copies and local trips remain. This cannot be undone.','删除账号将移除个人备份、你拥有的共享行程和旅伴访问权限。已另存的副本与本机行程保留。操作不可撤销。')}</T>
           {billing.applePass&&<T raw>{t('Use Restore purchases in a new China Atlas account with the same Apple Account. Your pass keeps its start date and remaining days.','使用同一 Apple 账户，在新的 China Atlas 账号中点“恢复购买”。通行证的生效日期和剩余天数不变。')}</T>}
           {billing.appleSubscription&&<>
             <T raw>{t('Deleting your account won’t cancel your subscription. Cancel it separately in your Apple Account to stop charges. You can restore an active subscription in a new China Atlas account.','删除账号不会取消订阅。请在 Apple 账户中另行取消，以免继续扣费。有效订阅可在新的 China Atlas 账号中恢复。')}</T>
             <Button mode="row" icon="external" onPress={()=>void openLink('https://apps.apple.com/account/subscriptions')
               .catch(()=>say(t('Open Subscriptions in your Apple Account settings.','请打开 Apple 账户设置中的“订阅”。')))}>
               {t('Open Apple subscriptions','打开 Apple 订阅管理')}</Button>
           </>}
         {billing.pass&&<T raw>{Platform.OS==='ios'?t('Remaining pass days keep their original start date.','通行证剩余天数的生效日期不变。'):t('Restore your remaining pass days with the same Google account. Your start date stays the same.','使用同一 Google 账号可恢复通行证的剩余天数，生效日期不变。')}</T>}
           {billing.subscription&&(Platform.OS==='ios'?
             <T raw>{t('Deleting your account won’t cancel your subscription. Cancel it where you subscribed to stop future charges.','删除账号不会取消订阅。请在原订阅处取消，以免继续扣费。')}</T>:<>
             <T raw>{t('Deleting your account won’t cancel your Google Play subscription. Google Play may keep charging you until you cancel.','删除账号不会取消 Google Play 订阅。取消订阅前，Google Play 可能会继续扣费。')}</T>
             {manage}
           </>)}
         </View>}
         {action('delete',t('Delete account','删除账号'),'row')}
         {confirm==='delete'&&<Button mode="plain" onPress={()=>ask('')}>Cancel</Button>}
       </>:<>
         <T raw kind="label">{t('Shared trip','共享行程')+(state.revision>0?t(' · Version ',' · 版本 ')+state.revision:'')+(state.members&&state.members>1?t(' · Travellers ',' · 人数 ')+state.members:'')}</T>
         {incoming?<SharedTitle plan={incoming}/>:<T raw>{state.code?t('Update the app to read this shared trip.','请更新应用以读取共享行程。'):t('No shared trip yet.','暂无共享行程。')}</T>}
         {incoming&&<SharedReview key={state.room+'-'+state.revision} team incoming={incoming} catalog={catalog} device={regional??trip}/>}
         {sharedRegion&&<Button onPress={()=>onRegional(sharedRegion)}>{t('Preview shared trip','预览共享行程')}</Button>}
         {remote&&<Button onPress={()=>onImport(remote)}>{t('Import as new trip','导入为新行程')}</Button>}
         {(!!regional||!!trip)&&<T raw kind="small">{t('Device · ','本机 · ')+(regional?regionalLabel(regional):label(trip!))}</T>}
         <T raw kind="small">{t('Manual sync shares dates, sights and preferences, including party size and budget level. Any member can replace the shared trip.','手动同步日期、景点及偏好，含人数与预算档位。所有成员都能替换共享行程。')}</T>
         {!regional&&<TimeChoice trip={trip} checked={timing} onChange={setTiming} disabled={busy}/>}
         {confirm==='push'&&<View style={{padding:12,gap:8,borderRadius:16,backgroundColor:palette.warningPale}}>
           <T raw>{state.code?t('Replace the shared trip with the trip on this device? Companions keep their saved copies.','用这台设备的行程替换共享行程？旅伴已保存到本机的副本会保留。'):
             t('Share this trip with the team? Reservations, addresses, notes and expenses are excluded.','要将这份行程共享给团队吗？不会共享预订、住址、备注或支出。')}</T>
           {remote?.days.some(day=>day.agent?.startTime)&&!timing&&<T raw kind="small" style={{color:palette.warning}}>{t('This replacement will remove shared start times.','此次替换会移除原先共享的游览时间。')}</T>}
           <Button mode="plain" onPress={()=>ask('')}>Cancel</Button>
         </View>}
         <View style={common.wrap}>
           {local&&action('push',state.code?t('Replace shared trip','替换共享行程'):t('Share current trip','共享当前行程'))}
           {action('read',t('Refresh','刷新'),'plain')}
         </View>
         <Button mode="soft" icon="people" disabled={busy} onPress={()=>{reset();if(section!=='team')pick('team')}}>{section==='team'?t('Done','完成'):t('Manage companions','管理旅伴')}</Button>
         {section==='team'&&<>
           {state.owner?<>
            <T raw kind="small">{t('Each new invite replaces the previous one and expires in 24 hours. A companion can edit the shared trip.','新邀请将替换旧邀请，24 小时有效，加入后可编辑共享行程。')}</T>
            {action('invite',t('Invite companion','邀请旅伴'),'primary')}
            {!!invitation&&<>
              <T raw selectable>{invitation}</T>
              <Button icon="copy" onPress={()=>onCopy(invitation)}>{t('Copy one-use invite · 24 h','复制一次性邀请 · 24 小时')}</Button>
            </>}
            {action('revoke',t('Remove all companions','移除所有旅伴'),'plain')}
            <T raw kind="card">{t('Join another team','加入其他团队')}</T>
            <T raw kind="small">{t('Your own shared trip will be available again after you leave the team.','退出团队后可重新查看自己的共享行程。')}</T>
            {privateKey(true)}{action('join',t('Join team','加入团队'),'soft',!validKey(typed.trim()))}
           </>:action('leave',t('Leave team','离开团队'))}
         </>}
         {onDone&&<Button mode="plain" onPress={onDone}>{t('Done','完成')}</Button>}
       </>}
     </>}
     {busy&&<T raw kind="small">{t('Connecting…','正在连接…')}</T>}
     {storageError&&<T raw kind="small" style={{color:palette.warning}}>{t('Couldn’t update sign-in. Check device storage.','登录状态未能更新，请检查设备存储。')}</T>}
   </>}
 </Panel>
}
