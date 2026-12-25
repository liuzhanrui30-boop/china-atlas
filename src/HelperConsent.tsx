import {useProviders,type Feature} from './providerChoice';
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {Button,Icon,Sheet,T,common,palette,radius} from './ui';
import {useLanguage} from './language';
import {withdrawConsent} from './account';
import {diagnosticsAllowed,diagnosticsChoice} from './diagnostics';
import {infoLink,privacyURL} from './endpoints';
import {openLink} from './externalLink';
import {agreed,consent} from './consentStore';

export function HelperConsent({onClose,onAgree,feature='helper'}:{onClose:()=>void;onAgree:()=>void;feature?:Feature}){
  const zh=useLanguage()==='zh',routes=useProviders(),route=routes?.[feature];
  const recipient=route?.[0]?.name??'DeepSeek',backup=route?.[1]?.name;
  const translationsOnly=routes?.questionsClosed===true||routes?.helper.length===0||!!routes&&routes.helper[0]?.id!==route?.[0]?.id;
  const noPhoto=routes?.photo.length===0;
  const agree=(onlyFirst=false)=>{consent(true,route,onlyFirst,translationsOnly,routes?.photo);onAgree()};
  if(route&&!route.length)return null;
  return <Sheet title={zh?'允许发送内容吗？':'Allow sharing?'} onClose={onClose}>
    {translationsOnly?<T raw>{zh?'在线翻译使用第三方 AI 服务 '+recipient+'。':'Online translation uses '+recipient+', an external AI service.'}</T>:
      <T raw>{zh?'小助手会把问题、这趟行程和最近最多 10 条消息发给第三方 AI 服务 '+recipient+'。内容包括饮食和行动需求等旅行偏好、儿童和老年人人数，不含酒店地址、预订和备注。':'Helper sends your question, this trip and up to 10 recent messages to '+recipient+', an external AI service. We also send travel preferences, including food and mobility needs, and the number of children and seniors. We exclude hotel addresses, bookings and notes.'}</T>}
    <T raw kind="small">{noPhoto?(zh?'翻译时只发送所选文字和语种。':'For translation we send your text and languages.'):
      (zh?'翻译时会发送所选文字或确认后的压缩照片及语种。':'For translation we send the text or resized photo you choose and the languages.')}</T>
    {backup&&<T raw>{zh?'若 '+recipient+' 超时或服务出错，可能会将同一请求发给 '+backup+'。':'If '+recipient+' times out or has a server error, we may send the same request to '+backup+'.'}</T>}
    {backup&&routes?.photo.length===1&&<T raw kind="small">{zh?'照片只发给 '+routes.photo[0]!.name+'。':'Photos go only to '+routes.photo[0]!.name+'.'}</T>}
    <T raw kind="small">{zh?'请先去掉个人信息。可随时在“账号与设置”中撤回同意。':'Leave out personal details. You can withdraw consent in Account and settings.'}</T>
    <View style={{flexDirection:'row',gap:12}}>
      <Button style={{flex:1,alignSelf:'stretch'}} onPress={()=>agree()}>{zh?'同意':'Agree'}</Button>
      <Button mode="soft" style={{flex:1,alignSelf:'stretch'}} onPress={onClose}>{zh?'暂不':'Not now'}</Button>
    </View>
    {backup&&<Button mode="plain" onPress={()=>agree(true)}>{zh?'仅使用 '+recipient:'Use '+recipient+' only'}</Button>}
  </Sheet>;
}

export function OfflineConsentSetting(){
  const routes=useProviders();
  return <ConsentSetting hidden={routes?.questionsClosed||routes?.helper.length===0} offline={routes?.helper.length===0&&!routes.text.length&&!routes.photo.length}/>;
}

export function ConsentSetting({hidden=false,offline=false}:{hidden?:boolean;offline?:boolean}={}){
  const zh=useLanguage()==='zh';
  const [sharing,share]=useState(diagnosticsAllowed);
  const [expanded,expand]=useState(false);
  const label=zh?'允许发送诊断':'Share diagnostics';
  const title=zh?'诊断 · '+(sharing?'已开启':'已关闭'):'Diagnostics · '+(sharing?'On':'Off');
  const [allowed,set]=useState(agreed),[failed,warn]=useState(false);
  const [linkFailed,linkError]=useState(false);
  return <>
    <T raw kind="label">{offline?(allowed?(zh?'之前的在线分享许可':'Previous sharing permission'):(zh?'离线短语':'Offline phrases')):hidden?(zh?'在线翻译':'Online translation'):(zh?'小助手和翻译':'Helper and translation')}</T>
    {allowed?<Button mode="row" onPress={async()=>{
      warn(!await withdrawConsent());set(agreed());
    }}>{zh?'撤回同意':'Withdraw consent'}</Button>:offline?
      <T raw kind="small">{zh?'打开“翻译”即可使用常用语。':'Open Translate to use the phrasebook.'}</T>:
      <T raw kind="small">{hidden?(zh?'发送前会先征求你的同意。':'We’ll ask before sending anything.'):(zh?'发送问题、文字或照片之前会先征求你的同意。':'We’ll ask before sending a question, text or photo.')}</T>}
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded}}
      aria-expanded={expanded} onPress={()=>expand(!expanded)} style={[common.row,{minHeight:44,minWidth:44}]}>
      <T raw kind="label" style={{flex:1,color:palette.ink}}>{title}</T>
      <Icon name={expanded?'down':'chevron'} size={16}/>
    </Pressable>
    {expanded&&<>
      <T raw kind="small">{zh?'发送崩溃和请求失败记录、每日活跃标记及新建行程次数。记录保留 30 天，不含账号、行程内容或错误原文。':'Reports cover crashes, failed requests, a daily activity code and new trip counts. They expire after 30 days and exclude account details, trip content and error messages.'}</T>
      <Button mode="row" icon="external" onPress={async()=>{
        linkError(false);
        try{await openLink(infoLink(privacyURL,zh?'zh':'en'))}catch{linkError(true)}
      }}>{zh?'阅读隐私政策':'Read privacy policy'}</Button>
      <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={sharing} accessibilityState={{checked:sharing}}
        style={[common.row,{minHeight:44}]} onPress={()=>{
          warn(!diagnosticsChoice(!sharing));share(diagnosticsAllowed());
        }}>
        <T raw kind="label" style={{flex:1,color:palette.ink}}>{label}</T>
        <View style={{borderRadius:radius.round,width:44,padding:3,backgroundColor:sharing?palette.accentFill:palette.control,
          alignItems:sharing?'flex-end':'flex-start'}}>
          <View style={{borderRadius:radius.round,width:20,height:20,backgroundColor:palette.onAccent}}/>
        </View>
      </Pressable>
      {linkFailed&&<View accessibilityLiveRegion="polite"><T raw kind="small">{zh?'无法打开隐私政策，请稍后重试。':'Couldn’t open the privacy policy. Try again later.'}</T></View>}
    </>}
    {failed&&<T raw kind="small">{zh?'设置未保存，请检查设备存储。':'Couldn’t save this setting. Check device storage.'}</T>}
  </>;
}
