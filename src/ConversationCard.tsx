import {currencySign,amountText} from './numberText';
import {useState} from 'react';
import {Pressable,StyleSheet,TextInput,useWindowDimensions,View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {useLanguage} from './language';
import {canSpeakMandarin,speakMandarin} from './speech';
import {answerNumber,cashCodes,replyChoices,say,talkLabels,type Field,type Reply,type Question} from './conversation';
import {Button,common,depth,Icon,palette,Sheet,T,type IconName} from './ui';

export function SpeechMark(){
  return <View pointerEvents="none" aria-hidden style={{width:52,height:50}}>
    <Svg width="100%" height="100%" viewBox="0 0 64 60">
      <Defs>
        <LinearGradient id="voiceA" x1="0.3" x2="0.8" y1="0" y2="1">
          <Stop stopColor="#9CF4EC"/><Stop offset="0.6" stopColor="#21C5CB"/><Stop offset="1" stopColor="#1295B3"/>
        </LinearGradient>
        <LinearGradient id="voiceB" x1="0.4" x2="0.66" y1="0" y2="1">
          <Stop stopColor="#7FB7FF"/><Stop offset="0.55" stopColor="#2C80FB"/><Stop offset="1" stopColor="#0656C4"/>
        </LinearGradient>
      </Defs>
      <Path fill="url(#voiceA)" d="M21 11 Q21 3 33 3 H49 Q61 3 61 15 V25 Q61 33 54 36 L56 43 L44 37 H32 Q21 37 21 25 Z"/>
      <Rect x="33" y="12" width="17" height="3.4" rx="1.7" fill="white" opacity=".91"/>
      <Path fill="#144B9E" opacity=".2" d="M19 16 H34 Q48 16 48 30 V37 H29 Q19 36 19 26 Z"/>
      <Path fill="url(#voiceB)" d="M3 32 Q3 19 17 19 H31 Q45 19 45 32 V38 Q45 51 31 51 H20 L7 58 L10 49 Q3 46 3 38 Z"/>
      {[15,24,33].map(cx=><Circle key={cx} cx={cx} cy="35" r="2.9" fill="white"/>)}
    </Svg>
  </View>;
}

const short:Partial<Record<Reply,IconName>>={
  left:'left',right:'right',straight:'up',up:'up',down:'down',back:'reset',yes:'check',no:'close',
  wait:'time',here:'pin',counter:'help',show:'ticket',ready:'check',later:'time',sold:'ticket',
  closed:'lock',follow:'walk',cash:'cash',received:'wallet',unpaid:'wallet',required:'calendar',walkin:'calendar',
};
const numberIcons:Record<Field,IconName>={platform:'train',gate:'ticket',floor:'layers',minutes:'timer',clock:'time',amount:'cash'};
const placeholders:Record<Field,string>={platform:'8A',gate:'B12',floor:'B1',minutes:'15',clock:'14:30',amount:'36.50'};
const label:Record<Field,string>={platform:'填写站台',gate:'填写检票口',floor:'填写楼层',minutes:'等几分钟',clock:'填写时间',amount:'填写金额'};

type Answer={visitor:string;chinese:string;value?:string;payment?:boolean};
function NumberPad({kind,language,onPick,onBack}:{
  kind:Field;language:string;onPick:(a:Answer)=>void;onBack:()=>void;
}){
  const [input,enter]=useState('');
  const [cash,currency]=useState<string>('CNY');
  const result=answerNumber(kind,input,cash);
  const value=kind==='amount'&&result?amountText(cash,result.slice(cash.length+1)):result;
  return <View style={styles.paper}>
    <T raw kind="card">{say(kind,'zh')}</T>
    {kind==='amount'&&<View style={common.wrap}>{cashCodes.map(code=>
      <Pressable key={code} accessibilityRole="button" accessibilityState={{selected:cash===code}} aria-pressed={cash===code} onPress={()=>currency(code)}
        style={[styles.code,code===cash&&{backgroundColor:palette.accentFill}]}>
        <T raw kind="label" style={{color:code===cash?palette.onPhoto:palette.accent}}>{currencySign(code)}</T>
      </Pressable>)}</View>}
    <TextInput autoFocus value={input} onChangeText={enter} accessibilityLabel={say(kind,'zh')} autoComplete="off"
      autoCapitalize="characters" autoCorrect={false} maxLength={12} keyboardType={kind==='minutes'?'number-pad':kind==='amount'?'decimal-pad':'default'}
      placeholder={placeholders[kind]} placeholderTextColor={palette.muted}
      style={[common.input,{fontSize:22,lineHeight:32,fontWeight:'600',minHeight:62,textAlign:'center'}]}/>
    {!!input.trim()&&!value&&<T raw kind="small" style={{color:palette.warning}}>请检查格式，例如 {placeholders[kind]}</T>}
    {value&&<T raw style={{textAlign:'center',fontVariant:['tabular-nums']}}>{value}</T>}
    <View style={common.wrap}>
      <Button mode="plain" onPress={onBack}>返回</Button>
      <Button style={{flexGrow:1}} disabled={!value} icon="check" onPress={()=>value&&onPick({
        value,visitor:say(kind,language),chinese:say(kind,'zh'),payment:kind==='amount',
      })}>确认回复</Button>
    </View>
  </View>;
}

export function ConversationCard({row,language,reverse,code,prior,onWrite,onClose,starred,onStar}:{
  row:Question;language:string;reverse:boolean;code:string;prior?:Question;onWrite:()=>void;onClose:()=>void;
  starred:boolean;onStar:()=>void;
}){
  const zh=useLanguage()==='zh';
  const labelText=talkLabels(language,zh);
  const [answer,pick]=useState<Answer>();
  const [kind,edit]=useState<Field>();
  const {width,fontScale}=useWindowDimensions();
  const small=width<360||fontScale>1.25;
  const rtl=language==='ar';
  const {options,numbers}=replyChoices(row.id);
  const response=answer??(reverse?row:undefined);
  const question=reverse?prior:row;
  const ask=question?.chinese??'';
  const fit=Math.floor(Math.min(600,width-82)/Math.max(1,Array.from(ask).length));
  const size=ask.length>75?24:fit>=28?Math.min(43,fit):small?29:34;
  const canStar=row.id>=0&&!answer;
  const starLabel=labelText(starred?'remove':'save');
  return <Sheet fullScreen title={response?code:'中文'} onClose={onClose}>
    <View style={{maxWidth:640,width:'100%',alignSelf:'center',gap:16,paddingBottom:12}}>
      {!!question&&<View style={[styles.prompt,response&&styles.past]}>
        <View style={[common.row,{justifyContent:'space-between',gap:8}]}>
          <T raw kind="label" style={{flex:1,color:response?palette.deep:palette.photoSoft,fontSize:15}}>
            {labelText('ask')} · {code}
          </T>
          {canStar&&<Pressable accessibilityRole="button" accessibilityLabel={starLabel} accessibilityState={{selected:starred}} aria-pressed={starred}
            onPress={onStar} style={styles.star}>
            <Icon name="heart" size={20} filled={starred} color={starred?palette.like:palette.onPhoto}/>
          </Pressable>}
        </View>
        <T raw selectable style={{color:response?palette.deep:palette.onPhoto,fontSize:response?20:size,
          lineHeight:response?29:Math.ceil(size*1.41),fontWeight:'600'}}>{ask}</T>
        {!response&&!!question.py&&<T raw selectable style={{color:palette.photoSoft,fontSize:15,lineHeight:22}}>{question.py}</T>}
        <T raw selectable style={{color:response?palette.soft:palette.onPhoto,fontSize:response?15:17,lineHeight:response?21:26,textAlign:rtl?'right':'left'}}>
          {question.visitor}
        </T>
        {!response&&canSpeakMandarin()&&<Pressable accessibilityRole="button" onPress={()=>speakMandarin(ask)}
          style={[common.row,{gap:8,alignSelf:'flex-start',minHeight:44,paddingHorizontal:12,borderRadius:22,backgroundColor:palette.photoLine}]}>
          <Icon name="message" color={palette.onPhoto} size={17}/>
          <T raw kind="label" style={{color:palette.onPhoto,fontSize:15}}>{labelText('speak')}</T>
        </Pressable>}
      </View>}
      {response?<View style={styles.paper} accessibilityLiveRegion="polite">
        <View style={common.row}>
          <SpeechMark/><T raw kind="label" style={{color:palette.deep,flex:1,textAlign:rtl?'right':'left'}}>{say('their',language)}</T>
        </View>
        <T raw selectable style={{fontSize:response.visitor.length>66?22:small?28:34,fontWeight:'600',lineHeight:response.visitor.length>66?34:43,
          color:palette.ink,textAlign:rtl?'right':'left'}}>{response.visitor}</T>
        {answer?.value&&<T raw selectable style={{fontSize:small?34:44,lineHeight:50,color:palette.accent,fontWeight:'700',
          fontVariant:['tabular-nums']}}>{answer.value}</T>}
        <T raw selectable style={{fontSize:17,lineHeight:26}}>{response.chinese}</T>
        {(answer?.payment||row.id===13||response.chinese===say('received','zh')||response.chinese===say('unpaid','zh'))&&
          <T raw style={{color:palette.warning,textAlign:rtl?'right':'left'}}>{say('check',language)}</T>}
        {!answer&&canStar&&<Button mode="soft" icon="heart" onPress={onStar}>{starLabel}</Button>}
        {answer&&<Button mode="soft" icon="reset" style={{paddingVertical:12,alignSelf:'stretch'}} onPress={()=>{edit(undefined);pick(undefined)}}>{labelText('change')+(zh?'':(small||language!=='en'?'\n':' · ')+'重新回复')}</Button>}
      </View>:kind?<NumberPad {...{kind,language,onPick:pick,onBack:()=>edit(undefined)}}/>:
      <View style={{gap:12}}>
        <View style={[common.row,{gap:12}]}>
          <SpeechMark/>
          <View style={{flex:1}}>
            <T raw kind="card">请点选回复</T>
            <T raw kind="small">{labelText('tap')}</T>
          </View>
        </View>
        {!!numbers.length&&<View style={common.wrap}>
          {numbers.map(key=><Button key={key} mode="soft" style={{flexGrow:1,minHeight:50}}
            icon={numberIcons[key]} onPress={()=>edit(key)}>{label[key]}</Button>)}
        </View>}
        <View style={styles.options}>
          {options.map(key=><Pressable key={key} accessibilityRole="button" accessibilityLabel={say(key,'zh')}
            onPress={()=>pick({visitor:say(key,language),chinese:say(key,'zh'),payment:key==='received'||key==='unpaid'})}
            style={({pressed})=>[common.row,styles.choice,small&&{flexBasis:104},pressed&&{backgroundColor:palette.tint}]}>
            {short[key]&&<Icon name={short[key]!} size={18} color={palette.accent}/>}
            <T raw style={{color:palette.ink,fontWeight:'600',fontSize:17,lineHeight:24,flexShrink:1,textAlign:'center'}}>{say(key,'zh').replace('。','')}</T>
          </Pressable>)}
        </View>
      </View>}
      <Button icon={response?'message':'switch'} mode={response?'primary':'outline'} style={{alignSelf:'stretch',minHeight:52}} onPress={response&&!reverse?onClose:onWrite}>
        {response&&!reverse?labelText('done'):reverse?labelText('translateReply'):labelText('reply')+(zh?'':(language!=='en'?'\n':' · ')+'请打字回复')}
      </Button>
    </View>
  </Sheet>;
}
const styles=StyleSheet.create({
  prompt:{borderRadius:22,borderBottomRightRadius:10,paddingHorizontal:20,paddingTop:12,paddingBottom:20,gap:12,backgroundColor:palette.accentFill},
  past:{gap:4,paddingVertical:16,backgroundColor:palette.tint},
  star:{width:44,height:44,borderRadius:22,backgroundColor:palette.photoLine,justifyContent:'center',alignItems:'center'},
  code:{minHeight:44,minWidth:51,paddingHorizontal:12,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:palette.tint},
  paper:{...depth.card,borderRadius:22,borderTopLeftRadius:10,padding:20,gap:12,backgroundColor:palette.paper,borderWidth:1,borderColor:palette.separator},
  options:{flexDirection:'row',gap:12,flexWrap:'wrap'},
  choice:{gap:8,minHeight:58,backgroundColor:palette.pale,borderRadius:16,justifyContent:'center',paddingHorizontal:12,paddingVertical:12,flexGrow:1,flexBasis:'44%'},
});
