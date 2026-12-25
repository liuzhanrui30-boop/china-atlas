import {useEffect,useRef,useState} from 'react';
import {Pressable,TextInput,View} from 'react-native';
import {agencyFields,fieldIssue,fieldLimits,type Agency,type AgencyFields} from './agency';
import {agencyTrip} from './agencyTrip';
import {deleteAgency,submitAgency} from './agencyClient';
import {agencyURL,infoLink,supportURL} from './endpoints';
import {displayDate} from './dateText';
import {sightTitle} from './sightTitle';
import {useLanguage} from './language';
import type {TripSource} from './tripHub';
import {Button,common,Icon,palette,radius,Sheet,spacing,T} from './ui';

const empty:AgencyFields={dates:'',group:'',priorities:'',budget:'',email:''};

function Option({label,checked,disabled,change}:{
  label:string;checked:boolean;disabled:boolean;change:(value:boolean)=>void;
}){
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{checked,disabled}} aria-checked={checked} onPress={()=>change(!checked)}
    style={[common.row,{minHeight:48,gap:spacing.sm}]}>
    <View style={{width:26,height:26,borderWidth:1,borderRadius:radius.small,alignItems:'center',
      justifyContent:'center',borderColor:checked?palette.accent:palette.control}}>
      {checked&&<Icon name="check"/>}
    </View>
    <T raw style={{flex:1}}>{label}</T>
  </Pressable>;
}

export function AgencyForm({agency,currentTrip,onClose,openUrl}:{
  agency:Agency;currentTrip?:TripSource;onClose:()=>void;openUrl:(url:string)=>void;
}){
  const lang=useLanguage(),t=(en:string,zh:string)=>lang==='zh'?zh:en;
  // Keep the official name visible alongside the familiar catalogue title.
  // Submit the exact attachment that was frozen when the form opened.
  function stopLabel(name:string){
    const title=sightTitle(name);
    return title===name||name.startsWith(title+' · ')?name:title+t(' ('+name+')','（'+name+'）');
  }
  const [fields,setFields]=useState(empty);
  const [attach,toggle]=useState(false),[consent,agree]=useState(false);
  // Freeze the displayed route for this form, including across background syncs.
  const [trip]=useState(()=>currentTrip?agencyTrip(currentTrip,lang):undefined);
  const [busy,wait]=useState(false),[error,report]=useState('');
  const [receipt,confirm]=useState(''),[deleting,ask]=useState(false),[deleted,done]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
  const labels={
    dates:t('Travel dates','出行日期'),group:t('Group size','出行人数'),
    priorities:t('What matters most','最看重什么'),budget:t('Budget range and currency','预算范围和币种'),
    email:t('Contact email','联系邮箱'),
  };
  const issue=agencyFields.map(key=>fieldIssue(key,fields[key])).find(Boolean);
  const message=error||(issue==='email'?t('Check your email address.','请检查邮箱地址。'):
    issue==='private'?t('Remove private details. Enter your email only in Contact email.','请去掉私人信息，邮箱只填在“联系邮箱”中。'):'');
  async function send(){
    if(pending.current||(!receipt&&(issue||!consent)))return;
    const controller=new AbortController();
    pending.current=controller;
    const timeout=setTimeout(()=>controller.abort(),15000);
    wait(true);report('');
    try{
      if(receipt){
        await deleteAgency(agencyURL,receipt,controller.signal);
        done(true);confirm('');
      }else{
        const {dates,group,priorities,budget,email}=fields;
        const code=await submitAgency(agencyURL,{agency,dates:dates.trim(),group:group.trim(),
          priorities:priorities.trim(),budget:budget.trim(),email:email.trim(),...(attach&&trip?{trip}:{})},
          controller.signal);
        confirm(code);setFields(empty);
      }
    }catch(e){
      if(pending.current!==controller)return;
      const status=e instanceof Error?e.message:'';
      report(status==='429'?t('Too many requests. Try again later.','请求过多，请稍后重试。'):
        receipt?t('Couldn’t confirm deletion. Check your receipt in Help and feedback.','未能确认删除结果，请到“帮助与反馈”查询回执。'):
        status==='404'||status==='409'?t('The agency is unavailable or has changed. Check Toolkit › All tools.','旅行社已变更或暂停服务，请到“工具” › “全部工具”查看。'):
        status==='400'?t('Check your entries and remove private details.','请检查填写的内容，去掉私人信息。'):
        t('Couldn’t confirm delivery. Your entries are still here. Try again.','未能确认是否送达。填写的内容还在，请重试。'));
    }finally{
      clearTimeout(timeout);
      if(pending.current===controller){pending.current=null;wait(false)}
    }
  }
  const alert=message&&<View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{message}</T></View>;
  const title=t('Plan with a travel agency','请旅行社规划行程');
  if(deleted)return <Sheet title={title} onClose={onClose}>
    <T raw>{t('Request and contact email deleted. Your saved trip is unchanged.','已删除请求和联系邮箱。已保存的行程不变。')}</T>
    <Button onPress={onClose}>{t('Done','完成')}</Button>
  </Sheet>;
  if(receipt)return <Sheet title={title} onClose={onClose}>
    <View accessibilityLiveRegion="polite" style={common.stack}>
      <T raw kind="card">{t('Request received','已收到请求')}</T>
      <T raw>{t('The agency will reply by email. Keep your receipt private. Use it in Help and feedback to check or delete this request.',
        '旅行社会通过邮件回复。请妥善保管回执，可在“帮助与反馈”中查询或删除请求。')}</T>
      <T raw kind="label">{t('Receipt number','回执号')}</T>
      <T raw selectable kind="small">{receipt}</T>
    </View>
    {deleting?<><T raw>{t('Delete this request and contact email? Your saved trip stays on this device.',
      '删除这条请求和联系邮箱？本机保存的行程会保留。')}</T>
      {alert}
      <Button disabled={busy} onPress={()=>void send()}>{busy?t('Deleting…','正在删除…'):t('Confirm deletion','确认删除')}</Button>
      <Button mode="plain" disabled={busy} onPress={()=>{ask(false);report('')}}>{t('Cancel','取消')}</Button>
    </>:<>
      <Button onPress={onClose}>{t('Done','完成')}</Button>
      <Button mode="plain" onPress={()=>openUrl(infoLink(supportURL,lang))}>{t('Help and feedback','帮助与反馈')}</Button>
      <Button mode="plain" onPress={()=>ask(true)}>{t('Delete request','删除请求')}</Button>
    </>}
  </Sheet>;
  return <Sheet title={title} form onClose={onClose}>
    <View style={common.stack}>
      <T raw kind="card">{agency.legalName}</T>
      <T raw kind="small">{t('Licence number','许可证号')+' · '+agency.licence}</T>
      <T raw>{t('The agency emails its own offer and invoice. China Atlas takes no payment and signs no contract.',
        '旅行社通过邮件发送自己的方案和发票。China Atlas 不收款、不签约。')}</T>
    </View>
    <T raw kind="small">{t('Leave out names, addresses, bookings, ID numbers and payment details.',
      '请勿填写姓名、地址、预订、证件号码或支付信息。')}</T>
    {agencyFields.map(key=><View key={key} style={common.stack}>
      <T raw kind="label">{labels[key]}</T>
      <TextInput accessibilityLabel={labels[key]} editable={!busy} maxLength={fieldLimits[key]}
        style={[common.input,key==='priorities'&&{minHeight:92,paddingVertical:spacing.sm,textAlignVertical:'top'}]}
        keyboardType={key==='email'?'email-address':'default'} autoCapitalize={key==='email'?'none':'sentences'}
        autoCorrect={false} multiline={key==='priorities'} value={fields[key]}
        onChangeText={text=>{setFields(old=>({...old,[key]:text}));report('')}}/>
    </View>)}
    {trip&&<View style={common.stack}>
      <Option label={t('Attach current trip','附上当前行程')} checked={attach} disabled={busy}
        change={value=>{toggle(value);agree(false);report('')}}/>
      {attach&&<>
        <T raw kind="label">{t('Trip preview','行程预览')}</T>
        <T raw kind="small">{t('Only these dates, destinations and sights will be attached.','仅附上以下日期、目的地和景点。')}</T>
        {trip.map(day=><T raw key={day.date}>{[displayDate(day.date,lang),day.destination,...day.stops.map(stopLabel)].join(' · ')}</T>)}
      </>}
    </View>}
    <View style={common.stack}>
      <T raw kind="small">{t('Your email is only for this request. We delete the request after 90 days or sooner with your receipt.',
        '邮箱仅用于回复这次请求。请求将在 90 天后删除，也可凭回执提前删除。')}</T>
      <Option label={t('I agree that China Atlas support can share this request with the agency above.',
        '我同意 China Atlas 客服将本次请求交给上述旅行社。')} checked={consent} disabled={busy} change={agree}/>
      {alert}
      <Button style={{alignSelf:'stretch'}} disabled={busy||!!issue||!consent} onPress={()=>void send()}>
        {busy?t('Sending…','正在发送…'):error?t('Try again','重试'):t('Send request','发送请求')}
      </Button>
    </View>
  </Sheet>;
}
