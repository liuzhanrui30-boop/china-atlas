import {useProviders} from './providerChoice';
import {openLink} from './externalLink';
import {HelperConsent} from './HelperConsent';
import {agreed} from './consentStore';
import {Report} from './Report';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { TextInput, View,ScrollView,Pressable } from 'react-native';
import { Button, Chip, common, palette, Panel, T, Sheet, GroupedList, ListRow, IconButton, Icon } from './ui';
import {languages} from './quickTranslate';
import {categories,offlineMatch,questions,savePhrases,starredPhrases,talkLabels,type Question} from './conversation';
import {ConversationCard,SpeechMark} from './ConversationCard';
import { canSpeakMandarin,speakMandarin } from './speech';
import * as Clipboard from 'expo-clipboard';
import { useLanguage, useTranslate } from './language';
import {SignReader} from './SignReader';
import {requestTranslation} from './translationRequest';
import { translateURL } from './endpoints';
import { looksPrivate } from './privacy';
import { read,write } from './storage';

function preference(){
  try{const lang=read('translate-language');if(lang&&Object.hasOwn(languages,lang))return lang}catch{}
  try{
    const primary=new Intl.DateTimeFormat().resolvedOptions().locale.split(/[-_]/)[0]!.toLowerCase();
    if(Object.hasOwn(languages,primary))return primary;
  }catch{}
  return 'en';
}
// Kept by the tab in memory only, separate from the Helper composer.
export type TranslationDraft={input?:string;reverse?:boolean;search?:string;browse?:boolean};
export function Translator({draft}:{draft?:TranslationDraft}) {
  const zh=useLanguage()==='zh',routes=useProviders();
  const textAllowed=routes?.text.length!==0,photoAllowed=routes?.photo.length!==0;
  const t=useTranslate(),c=(en:string,cn:string)=>zh?cn:en;
  const [prior,remember]=useState<Question>();
  const [saved,setSaved]=useState(starredPhrases);
  const [unsaved,failed]=useState(false);
  const [photo,openPhoto]=useState(false);
  const [large,show]=useState(false),[copied,mark]=useState(false),[menu,setMenu]=useState(false);
  const [language,pick]=useState(preference),[category,change]=useState(0);
  const [reverse,setReverse]=useState(draft?.reverse??false);
  const [input,setInput]=useState(draft?.input??''),[output,setOutput]=useState(()=>{
    const saved=input&&offlineMatch(language,reverse,input);
    return saved?(reverse?saved.visitor:saved.chinese):'';
  });
  useEffect(()=>{if(draft)Object.assign(draft,{input,reverse})},[draft,input,reverse]);
  const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
  const [online,setOnline]=useState(false),[error,setError]=useState('');
  const editor=useRef<ComponentRef<typeof TextInput>>(null);
  const pending=useRef<AbortController|null>(null);
  const code=languages[language]!,caption=talkLabels(language,zh);
  const from=reverse?'zh-CN':language,to=reverse?language:'zh-CN';
  const rows=useMemo(()=>questions(language),[language]);
  const match=useMemo(()=>input.trim()&&!online?offlineMatch(language,reverse,input):undefined,[input,language,online,reverse]);
  const row=match??{id:-1,chinese:reverse?input:output,visitor:reverse?output:input,py:''};
  const list=category===-1?saved:categories[category]!.ids;
  const suggestions=useMemo(()=>{
    const fold=(s:string)=>s.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').trim();
    if(!input.trim()||output||busy||confirm||looksPrivate(input))return [];
    const query=fold(input);
    return rows.filter(a=>[a.visitor,a.chinese,a.py].some(item=>fold(item).includes(query))).slice(0,4);
  },[input,output,busy,confirm,rows]);
  function favorite(){
    if(row.id<0)return;
    const next=saved.includes(row.id)?saved.filter(i=>i!==row.id):[row.id,...saved];
    if(category===-1&&!next.length)change(0);
    failed(!savePhrases(next));setSaved(next);
  }
  function showPhrase(choice:Question){
    reset();remember(undefined);
    setInput(reverse?choice.chinese:choice.visitor);
    setOutput(reverse?choice.visitor:choice.chinese);
    show(true);
  }
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
  function reset(){
    show(false);mark(false);setConfirm(false);setOnline(false);
    pending.current?.abort();pending.current=null;
    setBusy(false);setOutput('');setError('');
  }
  function type(value:string){
    reset();setInput(value);
    const saved=offlineMatch(language,reverse,value);
    if(saved)setOutput(reverse?saved.visitor:saved.chinese);
  }
  function swap(){
    remember(!reverse&&output&&!looksPrivate(input)&&!looksPrivate(output)?row:undefined);
    reset();setReverse(!reverse);setInput('');
    requestAnimationFrame(()=>editor.current?.focus());
  }
  async function translate(){
    const query=input.trim();
    if(!query||busy||output||!textAllowed)return;
    if(looksPrivate(query)){setError(caption('private'));return}
    if(!agreed(routes?.text,'text')){setConfirm(true);return}
    setConfirm(false);
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
    const timeout=setTimeout(()=>controller.abort(),16500);
    try{
      const result=await requestTranslation(translateURL,zh,{text:query,language,reverse},controller.signal);
      if('error' in result){
        if(pending.current===controller)setError(result.error);
        return;
      }
      const {data}=result;
      if(!data?.translation||typeof data.translation!=='string'||data.translation.length>1400)throw Error();
      if(pending.current===controller){setOutput(data.translation);setOnline(true)}
    }catch{
      if(pending.current===controller)setError(c('Online translation is unavailable. Try the offline phrases below.','在线翻译暂不可用，请尝试下方离线短语。'));
    }finally{
      clearTimeout(timeout);
      if(pending.current===controller){setBusy(false);pending.current=null}
    }
  }
  const picker=<Pressable accessibilityRole="button" accessibilityLabel={c('Choose language','选择语种')} onPress={()=>setMenu(true)} style={({pressed})=>[common.row,{flex:1,minHeight:44,justifyContent:'center',gap:4,borderRadius:16,backgroundColor:pressed?palette.tint:palette.pale}]}>
    <T raw style={{fontWeight:'600',color:palette.accent,flexShrink:1}}>{code}</T><Icon name="down" size={15}/>
  </Pressable>;
  const chinese=<T raw style={{fontWeight:'600',textAlign:'center',flex:1,color:palette.ink}}>中文</T>;
  return <>
    {prior&&<View style={{backgroundColor:palette.tint,padding:12,borderRadius:22,gap:4}}>
      <View style={common.row}><T raw kind="label" style={{flex:1}}>{caption('ask')}</T>
        <IconButton name="close" label={c('Forget question','清除上一句')} onPress={()=>remember(undefined)}/></View>
      <T raw selectable style={{color:palette.deep,fontWeight:'600'}}>{prior.chinese}</T>
      <T raw style={{textAlign:language==='ar'?'right':'left'}}>{prior.visitor}</T>
    </View>}
    <Panel style={{gap:12}}>
      <View style={common.row}>
        {reverse?chinese:picker}
        <IconButton round label="Switch languages" name="switch" onPress={swap}/>
        {reverse?picker:chinese}
      </View>
      <TextInput ref={editor} accessibilityLabel={caption('placeholder')} placeholder={reverse?'请在这里输入中文':caption('placeholder')} placeholderTextColor={palette.muted} multiline value={input} maxLength={360} onChangeText={type}
        style={[common.input,{minHeight:90,maxHeight:158,padding:12,paddingVertical:12,fontSize:17,lineHeight:26,backgroundColor:palette.pale,borderWidth:0,borderRadius:16,textAlign:from==='ar'?'right':'left',textAlignVertical:'top'}]} />
      {!!output?<View style={{gap:12}} accessibilityLiveRegion="polite">
        <View style={{backgroundColor:palette.tint,borderRadius:16,padding:12,gap:8}}>
          <T raw kind="label">{online?caption('check'):caption('offline')}</T>
          <T selectable raw kind="heading" style={{fontSize:22,lineHeight:34,color:palette.deep,textAlign:to==='ar'?'right':'left'}}>{output}</T>
        </View>
        {online&&<Report key={output} subject={{answer:output}}/>}
        <View style={common.wrap}>
          <Button icon="expand" style={{flexGrow:1}} onPress={()=>show(true)}>{caption('show')}</Button>
          {!reverse&&canSpeakMandarin()&&<Button mode="soft" onPress={()=>speakMandarin(output)}>{caption('speak')}</Button>}
          <Button icon="copy" mode="plain" onPress={()=>void Clipboard.setStringAsync(output).then(mark).catch(()=>setError(t('Select the text to copy it.')))}>{caption(copied?'copied':'copy')}</Button>
          <Button icon="switch" mode="plain" onPress={swap}>{caption('translateReply')}</Button>
          <Button mode="plain" onPress={()=>{type('');remember(undefined)}}>{caption('clear')}</Button>
        </View>
      </View>:<>
        <T raw kind="small">{textAllowed?caption('hint'):c('Online translation is unavailable. Try the offline phrases below.','在线翻译暂不可用，请尝试下方离线短语。')}</T>
        {textAllowed&&confirm&&<HelperConsent feature="text" onClose={()=>setConfirm(false)} onAgree={()=>void translate()}/>}
        <View style={common.wrap}>
          {textAllowed&&<Button style={{flexGrow:1}} disabled={busy||!input.trim()} onPress={()=>void translate()} icon="translate">{caption(busy?'busy':'action')}</Button>}
          {photoAllowed&&!input&&!busy&&<Button icon="photo" mode="soft" onPress={()=>openPhoto(true)}>{caption('menus')}</Button>}
          {busy&&<Button mode="plain" onPress={reset}>{caption('cancel')}</Button>}
          {!!input&&!confirm&&!busy&&<Button mode="plain" onPress={()=>{type('');remember(undefined)}}>{caption('clear')}</Button>}
        </View>
      </>}
      {!!suggestions.length&&<View style={{gap:4}}>
        <T raw kind="label">{caption('quick')}</T>
        {suggestions.map(r=><Pressable key={r.id} accessibilityRole="button" onPress={()=>showPhrase(r)}
          style={[common.row,{minHeight:54,paddingVertical:4,borderTopWidth:1,borderColor:palette.separator}]}>
          <View style={{flex:1}}><T raw style={{fontWeight:'600',textAlign:language==='ar'?'right':'left'}}>{r.visitor}</T>
            <T raw kind="small">{r.chinese}</T></View>
          <Icon name="expand" size={15}/>
        </Pressable>)}
      </View>}
      {!!error&&<View accessibilityLiveRegion="polite"><T raw kind="small" style={{color:palette.warning}}>{error}</T></View>}
      {!!error&&!output&&!looksPrivate(input)&&<Button mode="soft" icon="external" onPress={()=>void openLink('https://translate.google.com/?sl='+from+'&tl='+to+'&text='+encodeURIComponent(input)+'&op=translate').catch(()=>setError(t('Unable to open translation.')))}>Send to Google Translate</Button>}
    </Panel>
    {large&&output&&<ConversationCard {...{row,code,language,reverse,prior}} starred={saved.includes(row.id)}
      onStar={favorite} onWrite={swap} onClose={()=>show(false)}/>}
    {unsaved&&<T raw style={{color:palette.warning}}>{c('Favourites are only available until you close this window.','收藏暂时只能保留到关闭此窗口。')}</T>}
    {photoAllowed&&photo&&<SignReader language={language} onClose={()=>openPhoto(false)}/>}
    {menu&&<Sheet title="Choose language" onClose={()=>setMenu(false)}>
      <GroupedList>{Object.entries(languages).map(([id,label])=><ListRow key={id} title={label} trailing={language===id?<Icon name="check"/>:<View/>}
        onPress={()=>{reset();remember(undefined);pick(id);setInput('');setMenu(false);try{write('translate-language',id)}catch{}}}/>)}</GroupedList>
    </Sheet>}
    <View style={[common.row,{gap:12}]}>
      <SpeechMark/>
      <View style={{flex:1,gap:1}}>
        <T raw kind="card">{caption('quick')}</T>
        <T raw kind="small">{caption('intro')}</T>
      </View>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={common.row}>
      {!!saved.length&&<Chip label={caption('saved')} selected={category===-1} onPress={()=>change(-1)}/>}
      {categories.map(({label},i)=><Chip key={label} label={caption(label)} selected={i===category} onPress={()=>change(i)}/>)}
    </ScrollView>
    <GroupedList>{list.map(i=>{
      const choice=rows[i]!;
      const [a,b]=reverse?[choice.chinese,choice.visitor]:[choice.visitor,choice.chinese];
      return <Pressable key={i} accessibilityRole="button" onPress={()=>showPhrase(choice)}
          style={({pressed})=>[common.row,{paddingHorizontal:16,paddingVertical:12,minHeight:73},pressed&&{backgroundColor:palette.pale}]}>
        <View style={{flex:1,gap:3}}>
          <T raw kind="card" style={{textAlign:from==='ar'?'right':'left'}}>{a}</T>
          <T raw kind="small" style={{fontSize:15,lineHeight:22,textAlign:to==='ar'?'right':'left'}}>{b}</T>
        </View>
        <Icon name={saved.includes(i)?'heart':'expand'} filled={saved.includes(i)} size={17}/>
      </Pressable>;
    })}</GroupedList>
  </>;
}
