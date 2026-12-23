import {View} from 'react-native';
import {T} from './ui';
import {useLanguage} from './language';
import {dailyModelCalls} from './planLimits';

export function AssistantAccess({limit=dailyModelCalls,cloud=true}:{limit?:number;cloud?:boolean}){
 const zh=useLanguage()==='zh';
 return <View style={{gap:4}}>
   <T raw kind="card">{zh?'离线规划与常见问答 · 免登录，免费不限次':'Offline plans & FAQs · Free, unlimited, no sign-in'}</T>
   {cloud&&<>
     <T raw kind="small">{zh?'只需登录 China Atlas 即可使用平台接入的 DeepSeek 和旅伴同步。无需 DeepSeek 账号、中国手机号或实名认证。':
       'Sign in to China Atlas for built-in DeepSeek and trip sync. No DeepSeek account, Chinese phone number or identity check needed.'}</T>
     <T raw kind="small">{zh?'每账号每天最多免费调用模型 '+limit+' 次（UTC 零点重置）。一次提问可能调用多次。个人或平台额度用完可继续离线规划。':
       'Up to '+limit+' free model calls per account per day, resetting at midnight UTC. One question can use several calls. Switch offline if you hit an account or service limit.'}</T>
   </>}
 </View>;
}
