import {useState} from 'react';
import {Platform,TextInput,View} from 'react-native';
import {Button,common,Panel,T} from './ui';
import {useLanguage} from './language';
import {readSharedTrip,tripCode} from './transfer';
import {cities,type Place} from './catalog';
import {tripRoute,type Trip} from './planner';

const url=process.env.EXPO_PUBLIC_SYNC_URL;
const api=url?.startsWith('https://')?url:Platform.OS==='web'&&typeof location!=='undefined'&&location.hostname==='127.0.0.1'?'/api/sync':'';
type Snapshot={room:string;revision:number;owner:boolean;code?:string};
export function plannerAccess(endpoint:string){
 return api && endpoint===api.replace(/\/sync$/, '/plan') ? session : '';
}
let session='',snapshot:Snapshot|undefined;
export function forgetSync(){session='';snapshot=undefined}
export function Cloud({trip,catalog,onImport,onCopy,expanded}:{expanded?:boolean;trip?:Trip;catalog:Place[];onImport:(t:Trip)=>void;onCopy:(s:string)=>void}){
 const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
 const [show,expand]=useState(!!expanded),[access,set]=useState(''),[state,view]=useState(snapshot);
 const [secret,reveal]=useState(''),[invitation,invite]=useState(''),[busy,wait]=useState(false),[msg,say]=useState(''),[confirm,ask]=useState('');
 if(!api)return null;
 const remote=state?.code?readSharedTrip(state.code,catalog):undefined;
 const label=(v:Trip)=>tripRoute(v.preferences).map(id=>cities[id].name).join(' → ')+' · '+v.preferences.start+' · '+v.days.length+'d';
 async function run(action:string){
   if(busy)return;
   if(['push','delete','revoke','join'].includes(action)&&confirm!==action){ask(action);return}
   ask('');say('');wait(true);
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
   async function call(action:string,token:string){
     const response=await fetch(api,{method:'POST',signal:ctl.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({
       action,token,room:state?.room,revision:state?.revision,invite:action==='join'?access.trim():undefined,code:action==='push'&&trip?tripCode(trip):undefined})});
     if(!response.ok)throw Error(String(response.status));
     return response.json();
   }
   try{
     const token=action==='create'?'':session||access.trim();
     let data=await call(action,token);
     if(action==='create'){reveal(data.token);session=data.token;if(!data.room)data=await call('read',session)}
     if(action==='delete'){forgetSync();view(undefined);set('');invite('');reveal('');return}
     if(action==='invite'){invite(data.invite);return}
     if(typeof data.room!=='string'||!Number.isInteger(data.revision))throw Error();
     session=session||token; snapshot=data;view(data);set('');invite('');
     if(action==='push')say(t('Shared version saved.','共享版本已保存。'));
   }catch(e){say(e instanceof Error&&e.message==='429'?t('Too many requests. Try again later.','请求过多，请稍后再试。'):e instanceof Error&&e.message==='409'?t('A companion edited this route. Refresh and review before replacing it.','旅伴已更新路线，请刷新并检查后再替换。'):t('Check connection, account key or invite.','请检查网络、账号密钥或邀请。'))}
   finally{clearTimeout(timer);wait(false)}
 }
 const button=(action:string,title:string)=><Button disabled={busy} mode="soft" onPress={()=>void run(action)}>{confirm===action?t('Confirm · ','确认 · ')+title:title}</Button>;
 return <Panel>
 <Button mode="plain" icon="share" onPress={()=>expand(!show)}>{api.startsWith('/')?t('Team sync · local server','旅伴同步 · 本地服务器'):t('Team sync','旅伴同步')}</Button>
 {show&&<>
 <T raw kind="small">{t('One shared route per team. Members can replace it. Sync dates, preferences and stops only. Save your private key before closing. You need it to sign in again and it cannot be recovered.','每组一条共享路线，成员都能替换。只同步日期、偏好和景点。关闭前请保存私人密钥，再次登录需要它，丢失无法找回。')}</T>
 {!!secret&&<><T raw selectable>{secret}</T><Button onPress={()=>onCopy(secret)}>{t('Copy private account key','复制私人账号密钥')}</Button><Button mode="plain" onPress={()=>reveal('')}>{t('Hide key','隐藏密钥')}</Button></>}
 {!state||state.owner?<TextInput autoCapitalize="none" autoCorrect={false} secureTextEntry style={common.input} value={access} onChangeText={v=>{set(v);ask('')}} placeholder={state?t('Invitation code','邀请口令'):t('Private account key','私人账号密钥')}/>:null}
 {!state?<View style={common.wrap}>{button('create',t('Create account','创建账号'))}{button('read',t('Sign in','登录'))}</View>:<>
 <T raw>{t('Team version ','团队版本 ')+state.revision+' · '+(remote?label(remote):t('Empty','空'))}</T>
 {remote&&<Button onPress={()=>onImport(remote)}>{t('Import as new trip','导入为新行程')}</Button>}
 {!!trip&&<T raw>{t('Device · ','本机 · ')+label(trip)}</T>}
 <View style={common.wrap}>
 {button('read',t('Refresh','刷新'))}
 {trip&&button('push',t('Replace team route','替换团队路线'))}
 {state.owner?<>{button('invite',t('Invite companion','邀请旅伴'))}{!!access&&button('join',t('Join team','加入团队'))}{button('revoke',t('Remove all companions','移除所有旅伴'))}</>:button('leave',t('Leave team','离开团队'))}
 </View>
 {!!invitation&&<><T raw selectable>{invitation}</T><Button onPress={()=>onCopy(invitation)}>{t('Copy one-use invite · 24 h','复制一次性邀请 · 24 小时')}</Button></>}
 <Button mode="plain" disabled={busy} onPress={()=>{forgetSync();view(undefined);set('');invite('');reveal('');ask('');say('')}}>{t('Sign out','退出登录')}</Button>
 {button('delete',t('Delete account and owned route','删除账号和本人创建的路线'))}
 </>}
 {!!msg&&<T raw>{msg}</T>}
 </>}
 </Panel>
}
