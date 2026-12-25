import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {Button,Icon,Sheet,T,common,palette,radius} from './ui';
import {useLanguage} from './language';
import {withdrawConsent} from './account';
import {diagnosticsAllowed,diagnosticsChoice} from './diagnostics';
import {infoLink,privacyURL} from './endpoints';
import {openLink} from './externalLink';
import {agreed,consent} from './consentStore';

export function HelperConsent({onClose,onAgree}:{onClose:()=>void;onAgree:()=>void}){
  const zh=useLanguage()==='zh';
  return <Sheet title={zh?'允许发送内容吗？':'Allow sharing?'} onClose={onClose}>
    <T raw>{zh?'小助手会把问题、这趟行程和最近最多 10 条消息发给第三方 AI 服务 DeepSeek。内容包括饮食和行动需求等旅行偏好、儿童和老年人人数，不含酒店地址、预订和备注。':'Helper sends your question, this trip and up to 10 recent messages to DeepSeek, an external AI service. We also send travel preferences, including food and mobility needs, and the number of children and seniors. We exclude hotel addresses, bookings and notes.'}</T>
    <T raw kind="small">{zh?'翻译时会发送所选文字或确认后的压缩照片及语种。请先去掉个人信息。可随时在设置中撤回同意。':'For translation we send the text or resized photo you choose and the languages. Leave out personal details. You can withdraw consent in Settings.'}</T>
    <View style={{flexDirection:'row',gap:12}}>
      <Button style={{flex:1,alignSelf:'stretch'}} onPress={()=>{consent(true);onAgree()}}>{zh?'同意':'Agree'}</Button>
      <Button mode="soft" style={{flex:1,alignSelf:'stretch'}} onPress={onClose}>{zh?'暂不':'Not now'}</Button>
    </View>
  </Sheet>;
}

export function ConsentSetting(){
  const zh=useLanguage()==='zh';
  const [sharing,share]=useState(diagnosticsAllowed);
  const [expanded,expand]=useState(false);
  const label=zh?'允许发送诊断':'Share diagnostics';
  const title=zh?'诊断 · '+(sharing?'已开启':'已关闭'):'Diagnostics · '+(sharing?'On':'Off');
  const [allowed,set]=useState(agreed),[failed,warn]=useState(false);
  const [linkFailed,linkError]=useState(false);
  return <>
    <T raw kind="label">{zh?'小助手和翻译':'Helper and translation'}</T>
    {allowed?<Button mode="row" onPress={async()=>{
      warn(!await withdrawConsent());set(agreed());
    }}>{zh?'撤回同意':'Withdraw consent'}</Button>:
      <T raw kind="small">{zh?'发送问题、文字或照片之前会先征求你的同意。':'We’ll ask before sending a question, text or photo.'}</T>}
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
