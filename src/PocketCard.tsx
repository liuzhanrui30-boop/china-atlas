import {useId,useState} from 'react';
import {Pressable,StyleSheet,useWindowDimensions,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {useLanguage} from './language';
import {phrases,type Phrase} from './phrases';
import {common,depth,Icon,palette,T} from './ui';

const cards=[
  {label:['Metro','地铁'],pair:phrases['Rail & Metro'][1],color:['#122869','#1357BF','#309EE9']},
  {label:['Taxi','打车'],pair:phrases.Transport[0],color:['#082F4A','#006B80','#22B4B2']},
  {label:['Cash','现金'],pair:phrases.Payments[0],color:['#351C68','#5D37B2','#AB83F6']},
  {label:['Restroom','洗手间'],pair:['Where is the restroom?','请问洗手间在哪里？','Qǐngwèn xǐshǒujiān zài nǎlǐ?'],color:['#622343','#AD3B59','#F58B69']},
] as const satisfies readonly {label:readonly string[];pair:Phrase;color:readonly string[]}[];

function Waterfront({color}:{color:readonly string[]}){
  const id='pass'+useId().replace(/[^a-z0-9]/gi,'');
  return <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
    <Svg width="100%" height="100%" viewBox="0 0 350 190" preserveAspectRatio="none">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="0.27">
        <Stop stopColor={color[0]}/><Stop offset="0.7" stopColor={color[1]}/><Stop offset="1" stopColor={color[2]}/>
      </LinearGradient></Defs>
      <Rect width={350} height={190} fill={'url(#'+id+')'}/>
      <Path d="M0 171Q77 139 162 169T350 125V190H0Z" fill="white" opacity=".055"/>
      <Path d="M0 185Q90 158 155 181T350 157V190H0Z" fill="white" opacity=".08"/>
    </Svg>
    <View style={{position:'absolute',right:0,bottom:0,height:'100%',width:'46%'}}>
      <Svg width="100%" height="100%" viewBox="0 0 170 190" preserveAspectRatio="xMaxYMax meet">
        <G fill="none" stroke="white" opacity=".18">
          <Circle cx={116} cy={101} r={61}/><Circle cx={116} cy={101} r={79}/><Circle cx={116} cy={101} r={99}/>
        </G>
        <Circle cx={140} cy={87} r={20} fill="#FFE7B1" opacity=".87"/>
        <Path fill="white" opacity=".27" d="M14 175V159H26V154H34V150H45V162H53V139H64V143H75V122H82V156H88V133H104V161H110V110H122V125H137V135H149V127H155V114H170V175Z"/>
        <G stroke="#E3F6FF" fill="none" strokeLinejoin="round" opacity=".81">
          <Path strokeWidth={1.6} d="M75 175V123L79 112V105H82V100H87V105H90V112L94 123V175M85 100V87M101 175V85Q113 57 125 56Q118 96 128 175M106 173Q119 115 125 56M133 175L141 95L152 94L157 175M143 99H150L151 105H142ZM47 175L63 149L64 78V35M64 149L75 175M61 141V91M67 141V91M62 66H66"/>
          <Circle cx={64} cy={138} r={12} fill={color[1]}/><Circle cx={64} cy={88} r={8} fill={color[1]}/>
          <Circle cx={64} cy={64} r={3} fill="white"/>
          <Path d="M53 135H75M53 139H75M57 88H71M4 175H170M55 180H119M120 186H157M126 178H167M37 185H74"/>
        </G>
      </Svg>
    </View>
  </View>;
}

export function PocketCard({onShow,hotel}:{onShow:(en:string,cn:string,pinyin?:string)=>void;hotel?:string}){
  const zh=useLanguage()==='zh';
  const [index,select]=useState(0);
  const card=cards[index]!;
  const [en,cn,pinyin]=card.pair;
  const {width,fontScale}=useWindowDimensions();
  const small=width<360||fontScale>1.2;
  const size=small?21:width<600?24:30;
  const taxi=index===1&&!!hotel;
  return <View style={[styles.paper,depth.card]}>
    <Pressable accessibilityRole="button" accessibilityLabel={taxi?(zh?'出示今晚酒店地址':'Show tonight’s hotel address'):en}
      onPress={()=>taxi?onShow('Please take me to this hotel.','麻烦送我到这家酒店。\n'+hotel):onShow(en,cn,pinyin)}
      style={({pressed})=>[styles.card,{paddingHorizontal:small?16:20,backgroundColor:card.color[0]},pressed&&{opacity:.88}]}>
      <Waterfront color={card.color}/>
      <View style={[common.row,{justifyContent:'space-between'}]}>
        <View style={[common.row,{gap:8,flex:1}]}>
          <Icon name={taxi?'lock':'translate'} size={17} color={palette.onPhoto}/>
          <T raw kind="label" style={{color:palette.photoSoft,flexShrink:1}}>{taxi?(zh?'出示今晚酒店地址':'Show tonight’s hotel'):(zh?'轻点放大 · 离线可用':'Tap to show · Offline')}</T>
        </View>
        <View style={styles.expand}><Icon name="expand" size={16} color={palette.onPhoto}/></View>
      </View>
      <View style={{gap:4,paddingRight:'29%'}}>
        <T raw kind="heading" style={{color:palette.onPhoto,fontSize:size,lineHeight:size+7,letterSpacing:0}}>{taxi?'请送我到这家酒店。':cn}</T>
        <T raw style={{fontSize:15,lineHeight:20,color:palette.photoSoft,fontWeight:'500'}}>{taxi?'Please take me to this hotel.':en}</T>
      </View>
    </Pressable>
    <View style={[common.wrap,{gap:3,padding:4}]}>
      {cards.map(({label},i)=><Pressable key={label[0]} accessibilityRole="button" accessibilityState={{selected:i===index}} aria-pressed={i===index}
        onPress={()=>select(i)} style={({pressed})=>[styles.option,{backgroundColor:index===i?card.color[0]:pressed?palette.pale:palette.paper},
          small&&{paddingHorizontal:4},fontScale>1.18&&{minWidth:'32%',flexBasis:'43%'}]}>
        <T raw kind="label" style={{fontSize:15,letterSpacing:-.15,color:index===i?palette.onPhoto:palette.soft}}>{label[zh?1:0]}</T>
      </Pressable>)}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  paper:{backgroundColor:palette.paper,borderRadius:22,overflow:'hidden'},
  card:{minHeight:154,gap:12,justifyContent:'space-between',paddingVertical:16,paddingBottom:20},
  expand:{width:31,height:31,borderRadius:16,backgroundColor:palette.photoGlass,alignItems:'center',justifyContent:'center'},
  option:{borderRadius:22,flexGrow:1,minHeight:44,paddingHorizontal:8,alignItems:'center',justifyContent:'center'},
});
