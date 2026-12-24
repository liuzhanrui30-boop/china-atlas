import {View} from 'react-native';
import {T} from './ui';
import {useLanguage} from './language';
import {freeQuestions} from './planLimits';

export function AssistantAccess({cloud=true}:{cloud?:boolean}){
 const zh=useLanguage()==='zh';
 return <View style={{gap:4}}>
   <T raw kind="card">{zh?'离线规划与常见问答 · 免登录，免费不限次':'Offline plans & FAQs · Free, unlimited, no sign-in'}</T>
   {cloud&&<>
     <T raw kind="small">{zh?'私人密钥可以同步行程。在线提问需验证登录身份。每个已验证账号共有 '+freeQuestions+' 次免费提问，收到回答才计次。':
       'A private key lets you sync trips. Each verified account gets '+freeQuestions+' free questions in total. Only answered questions count.'}</T>
   </>}
 </View>;
}
