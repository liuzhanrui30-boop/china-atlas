import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking,TextInput, View,ScrollView,Pressable, useWindowDimensions } from 'react-native';
import { Button, Chip, common, palette, Panel, T, Sheet, GroupedList, ListRow, IconButton, Icon } from './ui';
import { languages,quickPairs,quickTranslate } from './quickTranslate';
import { canSpeakMandarin,speakMandarin } from './speech';
import * as Clipboard from 'expo-clipboard';
import { useLanguage, useTranslate } from './language';
import { phrases } from './phrases';
import {SignReader} from './SignReader';
import { translateURL } from './endpoints';
import { looksPrivate } from './privacy';
import { read,write } from './storage';

const groups=[
  {label:'Essentials',ids:[7,5,6,0]},
  {label:'Transport',ids:[4,2,8,9,1]},
  {label:'Hotel & food',ids:[10,11,14,15]},
  {label:'Payments',ids:[3,12,13]},
  {label:'Help',ids:[16,17]},
];
function preference(){
  try{const lang=read('translate-language');if(lang&&Object.hasOwn(languages,lang))return lang}catch{}
  return 'en';
}
export function Translator() {
  const zh=useLanguage()==='zh';
  const t=useTranslate(),c=(en:string,cn:string)=>zh?cn:en;
  const [photo,openPhoto]=useState(false);
  const [large,show]=useState(false),[copied,mark]=useState(false),[menu,setMenu]=useState(false);
  const [language,pick]=useState(preference),[category,change]=useState(0);
  const [reverse,setReverse]=useState(false);
  const [input,setInput]=useState(''),[output,setOutput]=useState('');
  const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
  const [online,setOnline]=useState(false),[error,setError]=useState('');
  const editor=useRef<ComponentRef<typeof TextInput>>(null);
  const pending=useRef<AbortController|null>(null);
  const code=languages[language]!;
  const from=reverse?'zh-CN':language,to=reverse?language:'zh-CN';
  const pairs=quickPairs(language,reverse);
  const {width,fontScale}=useWindowDimensions();
  // Only short Chinese lines are fitted. Longer messages and enlarged system type can wrap.
  const fit=Math.floor(Math.min(636,width-54)/Math.max(1,Array.from(output).length));
  const largeType=output.length>90?29:!reverse&&fontScale<=1&&fit>=28?Math.min(42,fit):39;
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
  function reset(){
    show(false);mark(false);setConfirm(false);setOnline(false);
    pending.current?.abort();pending.current=null;
    setBusy(false);setOutput('');setError('');
  }
  function type(value:string){
    reset();setInput(value);
    const saved=quickTranslate(language,reverse,value);
    if(saved){setOutput(saved);return}
    if(language==='en'){
      const pair=Object.values(phrases).flat().find(item=>item[reverse?1:0].toLowerCase()===value.trim().toLowerCase());
      if(pair)setOutput(pair[reverse?0:1]);
    }
  }
  function swap(){
    reset();setReverse(!reverse);setInput('');
    requestAnimationFrame(()=>editor.current?.focus());
  }
  async function translate(){
    const query=input.trim();
    if(!query||busy||output)return;
    if(looksPrivate(query)){setError(c('Remove private codes and document numbers first.','请先移除个人密钥、证件号和支付号码。'));return}
    if(!confirm){setConfirm(true);return}
    setConfirm(false);
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
    const timeout=setTimeout(()=>controller.abort(),16500);
    try{
      const res=await fetch(translateURL,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({text:query,language,reverse}),signal:controller.signal});
      if(!res.ok)throw Error(String(res.status));
      const data=await res.json();
      if(!data?.translation||typeof data.translation!=='string'||data.translation.length>1400)throw Error();
      if(pending.current===controller){setOutput(data.translation);setOnline(true)}
    }catch(e){
      if(pending.current===controller)setError(e instanceof Error&&e.message==='429'?
        c('Online translation limit reached. Use offline phrases or try later.','在线翻译额度已用完，请使用离线短语或稍后再试。'):
        c('Online translation is unavailable. Try the offline phrases below.','在线翻译暂不可用，请尝试下方离线短语。'));
    }finally{
      clearTimeout(timeout);
      if(pending.current===controller){setBusy(false);pending.current=null}
    }
  }
  const picker=<Pressable accessibilityRole="button" accessibilityLabel={c('Choose language','选择语种')} onPress={()=>setMenu(true)} style={({pressed})=>[common.row,{flex:1,minHeight:44,justifyContent:'center',gap:4,borderRadius:18,backgroundColor:pressed?palette.tint:palette.pale}]}>
    <T raw style={{fontWeight:'600',color:palette.green,flexShrink:1}}>{code}</T><Icon name="down" size={15}/>
  </Pressable>;
  const chinese=<T raw style={{fontWeight:'600',textAlign:'center',flex:1,color:palette.ink}}>中文</T>;
  return <>
    <Panel style={{gap:12}}>
      <View style={common.row}>
        {reverse?chinese:picker}
        <IconButton round label="Switch languages" name="switch" onPress={swap}/>
        {reverse?picker:chinese}
      </View>
      <TextInput ref={editor} accessibilityLabel={t('Text to translate')} placeholder={reverse?'请在这里输入中文':t('Text to translate')} placeholderTextColor={palette.muted} multiline value={input} maxLength={360} onChangeText={type}
        style={[common.input,{minHeight:90,maxHeight:158,padding:14,paddingVertical:14,fontSize:18,lineHeight:26,backgroundColor:'#F5F8FC',borderWidth:0,borderRadius:15,textAlign:from==='ar'?'right':'left',textAlignVertical:'top'}]} />
      {!!output?<View style={{gap:12}} accessibilityLiveRegion="polite">
        <View style={{backgroundColor:'#EAF3FF',borderRadius:15,padding:14,gap:7}}>
          <T raw kind="label">{online?c('DeepSeek · Check important details','DeepSeek · 请核实重要细节'):c('Offline phrase','离线短语')}</T>
          <T selectable raw kind="heading" style={{fontSize:24,lineHeight:34,color:'#153E75',textAlign:to==='ar'?'right':'left'}}>{output}</T>
        </View>
        <View style={common.wrap}>
          <Button icon="expand" onPress={()=>show(true)}>{c('Show large','大字出示')}</Button>
          {!reverse&&canSpeakMandarin()&&<Button mode="soft" onPress={()=>speakMandarin(output)}>{c('Speak Chinese','朗读中文')}</Button>}
          <Button icon="copy" mode="plain" onPress={()=>void Clipboard.setStringAsync(output).then(mark).catch(()=>setError(t('Select the text to copy it.')))}>{copied?c('Copied','已复制'):c('Copy','复制')}</Button>
          <Button icon="switch" mode="plain" onPress={swap}>{c('Translate a reply','请对方回复')}</Button>
          <Button mode="plain" onPress={()=>type('')}>Clear</Button>
        </View>
      </View>:<>
        {confirm?<View style={[common.row,{padding:12,backgroundColor:palette.tint,borderRadius:14}]}>
          <Icon name="privacy" size={19}/>
          <T raw kind="small" style={{flex:1,color:palette.forest}}>{reverse?
            c('Send to DeepSeek? 请确认发送给 DeepSeek 翻译，并移除个人信息。','将所选文字与语种发送给 DeepSeek 翻译？请勿输入个人信息。'):
            c('Send this text and language pair to DeepSeek via China Atlas? Leave out personal information.','通过 China Atlas 将这段文字与语种发给 DeepSeek？请勿输入个人信息。')}</T>
        </View>:<T raw kind="small">{c('Saved phrases work offline. We’ll ask before sending other text to DeepSeek.','常用语可离线匹配。其他内容经确认后发送至 DeepSeek 翻译。')}</T>}
        <View style={common.wrap}>
          <Button style={{flexGrow:1}} disabled={busy||!input.trim()} onPress={()=>void translate()} icon="translate">{busy?'Translating…':confirm?c('Send to DeepSeek','发送至 DeepSeek'):'Translate'}</Button>
          {!input&&!busy&&<Button icon="photo" mode="soft" onPress={()=>openPhoto(true)}>{c('Menus & signs','菜单与路牌')}</Button>}
          {(confirm||busy)&&<Button mode="plain" onPress={reset}>Cancel</Button>}
          {!!input&&!confirm&&!busy&&<Button mode="plain" onPress={()=>type('')}>Clear</Button>}
        </View>
      </>}
      {!!error&&<T raw kind="small" style={{color:palette.warning}}>{error}</T>}
      {!!error&&!output&&!looksPrivate(input)&&<Button mode="soft" icon="external" onPress={()=>void Linking.openURL('https://translate.google.com/?sl='+from+'&tl='+to+'&text='+encodeURIComponent(input)+'&op=translate').catch(()=>setError(t('Unable to open translation.')))}>Send to Google Translate</Button>}
    </Panel>
    {large&&<Sheet fullScreen title={to==='zh-CN'?'中文':code} onClose={()=>show(false)}>
      <View style={{alignSelf:'center',width:'100%',maxWidth:640,paddingHorizontal:7,paddingTop:20,gap:22}}>
        <T raw selectable style={{fontSize:largeType,lineHeight:Math.ceil(largeType*1.44),fontWeight:'600',color:palette.ink,textAlign:to==='ar'?'right':'left'}}>{output}</T>
        <View style={common.rule}/>
        <T raw selectable style={{fontSize:19,lineHeight:28,textAlign:from==='ar'?'right':'left'}}>{input}</T>
        {!reverse&&canSpeakMandarin()&&<Button mode="soft" style={{alignSelf:'stretch'}} onPress={()=>speakMandarin(output)}>{c('Speak Chinese','朗读中文')}</Button>}
        <Button style={{alignSelf:'stretch',minHeight:50}} icon="switch" onPress={swap}>
          {reverse?c('Translate a reply','继续翻译'):c('Reply in Chinese · 请您回复','请对方用中文回复')}
        </Button>
      </View>
    </Sheet>}
    {photo&&<SignReader language={language} onClose={()=>openPhoto(false)}/>}
    {menu&&<Sheet title="Choose language" onClose={()=>setMenu(false)}>
      <GroupedList>{Object.entries(languages).map(([id,label])=><ListRow key={id} title={label} trailing={language===id?<Icon name="check"/>:<View/>}
        onPress={()=>{reset();pick(id);setInput('');setMenu(false);try{write('translate-language',id)}catch{}}}/>)}</GroupedList>
    </Sheet>}
    <View style={[common.row,{gap:7}]}>
      <Icon name="disconnected" size={17} color={palette.soft}/>
      <T raw kind="card">{c('Quick phrases · offline','常用语 · 离线')}</T>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={common.row}>
      {groups.map(({label},i)=><Chip key={label} label={label} selected={i===category} onPress={()=>change(i)}/>)}
    </ScrollView>
    <GroupedList>{groups[category]!.ids.map(i=>{
      const [a,b]=pairs[i]!;
      return <Pressable key={a} accessibilityRole="button" onPress={()=>{reset();setInput(a);setOutput(b);show(true)}}
          style={({pressed})=>[common.row,{paddingHorizontal:16,paddingVertical:13,minHeight:73},pressed&&{backgroundColor:palette.pale}]}>
        <View style={{flex:1,gap:3}}>
          <T raw kind="card" style={{textAlign:from==='ar'?'right':'left'}}>{a}</T>
          <T raw kind="small" style={{fontSize:15,lineHeight:22,textAlign:to==='ar'?'right':'left'}}>{b}</T>
        </View>
        <Icon name="expand" size={17}/>
      </Pressable>;
    })}</GroupedList>
  </>;
}
