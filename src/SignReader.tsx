import {HelperConsent} from './HelperConsent';
import {agreed} from './consentStore';
import {Report} from './Report';
import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,View} from 'react-native';
import {z} from 'zod';
import {translationHeaders,translationLimit} from './translationRequest';
import {signURL} from './endpoints';
import {useLanguage} from './language';
import {chooseSign} from './photoPreview';
import {languages} from './quickTranslate';
import {canSpeakMandarin,speakMandarin} from './speech';
import {Button,common,Icon,Panel,palette,Sheet,T} from './ui';

const item=z.object({original:z.string().min(1).max(190),translated:z.string().min(1).max(190)});
const reply=z.object({items:z.array(item).max(10)});
type Line=z.infer<typeof item>;

export function SignReader({language,onClose}:{language:string;onClose:()=>void}){
  const zh=useLanguage()==='zh',c=(en:string,cn:string)=>zh?cn:en;
  const [permission,ask]=useState(false);
  const [jpeg,set]=useState<string>(),[error,fail]=useState('');
  const [items,read]=useState<Line[]>(),[large,show]=useState<Line>();
  const [busy,loading]=useState(false);
  const current=useRef<AbortController|null>(null);
  const ticket=useRef(0);
  const stop=()=>{
    ticket.current++;
    current.current?.abort();
    current.current=null;
  };
  useEffect(()=>stop,[]);
  function close(){stop();onClose()}
  function clear(){stop();set(undefined);read(undefined);show(undefined);fail('');loading(false)}
  async function choose(){
    clear();
    const n=ticket.current;
    try{
      const selection=await chooseSign();
      if(ticket.current===n)set(selection);
    }catch{
      if(ticket.current===n)fail(c('Choose a clear JPG or PNG under 14 MB. Crop to the text and try again.',
        '请选择小于 14 MB 的清晰 JPG 或 PNG，建议先裁剪至文字区域。'));
    }
  }
  async function submit(approved=false){
    if(!jpeg||current.current||items)return;
    if(!approved&&!agreed()){ask(true);return}
    const controller=new AbortController();
    current.current=controller;loading(true);fail('');
    const timeout=setTimeout(()=>controller.abort(),27000);
    try{
      const response=await fetch(signURL,{
        method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:await translationHeaders(signURL,zh),body:JSON.stringify({language,jpeg}),signal:controller.signal,
      });
      if(response.status===429){
        const message=await translationLimit(response,zh);
        if(current.current===controller)fail(message);
        return;
      }
      if(!response.ok)throw Error(String(response.status));
      const parsed=reply.parse(await response.json());
      if(current.current===controller)read(parsed.items);
    }catch(e){
      if(current.current===controller){
        const code=e instanceof Error?e.message:'';
        fail(['400','413'].includes(code)?c('Try a smaller crop with just the Chinese text.','请裁剪至少量中文后重试。'):
          c('Couldn’t read the photo. Check your connection or use offline phrases.','未能识别照片，请检查网络或改用离线短语。'));
      }
    }finally{
      clearTimeout(timeout);
      if(current.current===controller){current.current=null;loading(false)}
    }
  }
  return <Sheet title={c('Menus & signs','菜单与路牌')} detail={'中文 → '+languages[language]} onClose={close}>
    {!jpeg?<Panel style={{gap:12}}>
      <View style={[common.row,{gap:12}]}>
        <View style={{backgroundColor:palette.tint,width:51,height:51,borderRadius:16,alignItems:'center',justifyContent:'center'}}>
          <Icon name="photo" size={26}/>
        </View>
        <T raw kind="card" style={{flex:1}}>{c('Choose a close-up of Chinese text','选择一张清晰的中文近照')}</T>
      </View>
      <T raw>{c('Crop out people and personal details. Use a menu or public sign, never a ticket, ID, payment code or medical document.',
        '请裁掉人脸和个人信息。仅选择菜单或公共标识，切勿上传票据、证件、付款码或医疗文件。')}</T>
      <Button icon="photo" style={{alignSelf:'stretch'}} onPress={()=>void choose()}>{c('Choose photo','选择照片')}</Button>
      <T raw kind="small">{c('Preview on this device first. Translation needs a connection.','先在本机预览，翻译时需要联网。')}</T>
    </Panel>:<>
      <Image accessible accessibilityLabel={c('Selected photo','已选择的照片')} resizeMode="contain"
        source={{uri:'data:image/jpeg;base64,'+jpeg}} style={{width:'100%',height:items?.length?134:203,borderRadius:22,backgroundColor:palette.night}}/>
      {!items?<Panel style={{gap:12}}>
        <T raw kind="card">{c('Send this photo for translation?','发送这张照片翻译？')}</T>
        <T raw style={{fontSize:15,lineHeight:22}}>{c('The translator receives a resized copy and your chosen language. The photo isn’t saved to your trip.',
          '翻译服务会收到压缩副本和所选语种，照片不会保存到行程。')}</T>
        <T raw kind="small">{c('Check again for people, documents or payment details.','请再次确认没有人脸、证件或付款信息。')}</T>
        <Button disabled={busy} style={{alignSelf:'stretch'}} icon="translate" onPress={()=>void submit()}>
          {busy?c('Reading photo…','识别中…'):c('Translate photo','翻译照片')}
        </Button>
        <Button mode="plain" style={{alignSelf:'center'}} onPress={clear}>{busy?c('Stop waiting','停止等待'):c('Remove photo','移除照片')}</Button>
      </Panel>:items.length?<Panel style={{gap:12}}>
        <T raw kind="small">{c('Up to 10 lines · Check amounts and directions against the original. Never rely on a photo for allergy or safety decisions.',
          '最多识别 10 行。金额与方向请核对原文，过敏和安全问题请向专业人员确认。')}</T>
        {items.map((row,i)=><Pressable key={i} accessibilityRole="button" onPress={()=>show(row)}
          style={({pressed})=>[common.row,{borderTopWidth:1,borderTopColor:palette.separator,paddingTop:12,minHeight:55},pressed&&{opacity:.7}]}>
          <View style={{flex:1,gap:4}}>
            <T raw kind="card">{row.original}</T>
            <T raw style={{textAlign:language==='ar'?'right':'left'}}>{row.translated}</T>
          </View>
          <Icon name="expand" size={17}/>
        </Pressable>)}
        <Report key={items.map(row=>row.translated).join('\n')} subject={{answer:items.map(row=>row.translated).join('\n')}}/>
      </Panel>:<T raw>{c('No clear Chinese text found. Try a closer photo in brighter light.','未识别到清晰中文。请靠近文字，在光线更好的地方拍照。')}</T>}
      {!!items&&<Button mode="soft" icon="photo" onPress={()=>void choose()}>{c('Choose another photo','换一张照片')}</Button>}
    </>}
    {permission&&<HelperConsent onClose={()=>ask(false)} onAgree={()=>{ask(false);void submit(true)}}/>}
    {!!error&&<View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{error}</T></View>}
    {large&&<Sheet fullScreen title={c('Show in Chinese','中文出示')} onClose={()=>show(undefined)}>
      <T raw kind="heading" selectable style={{fontSize:34,lineHeight:51}}>{large.original}</T>
      <View style={common.rule}/>
      <T raw selectable style={{fontSize:20,lineHeight:29,textAlign:language==='ar'?'right':'left'}}>{large.translated}</T>
      {canSpeakMandarin()&&<Button icon="translate" onPress={()=>speakMandarin(large.original)}>Speak Mandarin</Button>}
    </Sheet>}
  </Sheet>;
}
