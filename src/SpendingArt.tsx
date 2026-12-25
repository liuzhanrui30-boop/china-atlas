import {numberText,currencySign,amountText} from './numberText';
import {displayDate} from './dateText';
import {useId} from 'react';
import {Pressable,StyleSheet,View,useWindowDimensions} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {categories,spendText,type Category,type SpendingContext,type totals} from './spending';
import {useLanguage} from './language';
import {useMoney} from './moneyStore';
import {quote} from './money';
import {common,depth,Icon,T,type IconName} from './ui';

export const expenseStyle:Record<Category,{en:string;zh:string;icon:IconName;ink:string;fill:string;color:string}>={
  food:{en:'Food',zh:'餐饮',icon:'food',ink:'#A24B0C',fill:'#FFF1DA',color:'#FFD083'},
  transport:{en:'Transport',zh:'交通',icon:'train',ink:'#164EB8',fill:'#E6F2FF',color:'#82C4FF'},
  stay:{en:'Stay',zh:'住宿',icon:'bed',ink:'#5936B1',fill:'#F1EBFF',color:'#B9ACFF'},
  sight:{en:'Tickets',zh:'门票',icon:'ticket',ink:'#086752',fill:'#DFF8EE',color:'#70F0C1'},
  shopping:{en:'Shopping',zh:'购物',icon:'trip',ink:'#9E2E54',fill:'#FFEBF1',color:'#FFA4B6'},
  other:{en:'Other',zh:'其他',icon:'more',ink:'#394A66',fill:'#E9EEF4',color:'#D7DFEC'},
};
type Breakdown=ReturnType<typeof totals>;
function Segments({data,size}:{data:Breakdown;size:number}){
  let cursor=0;
  const length=2*Math.PI*39;
  return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <Svg viewBox="0 0 100 100" width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx="50" cy="50" r="39" fill="none" stroke="#FFFFFF" strokeOpacity=".16" strokeWidth={10}/>
      {data.spent>0&&categories.map(k=>{
        const amount=data.groups[k],l=amount/data.spent*length;
        if(!amount)return null;
        const offset=cursor;cursor+=l;
        const gap=amount===data.spent?0:Math.min(2,l*.2);
        return <Circle key={k} cx={50} cy={50} r={39} fill="none" stroke={expenseStyle[k].color} strokeWidth={10}
          strokeDasharray={[l-gap,length-l+gap]} strokeDashoffset={-offset} transform="rotate(-90 50 50)"/>;
      })}
    </Svg>
    <Icon name="wallet" color="#fff" size={size*.31}/>
  </View>;
}

export function SpendSummary({context,data,onLimit}:{context:SpendingContext;data:Breakdown;onLimit:()=>void}){
  const id='balance'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const {width,fontScale}=useWindowDimensions(),zh=useLanguage()==='zh';
  const {book,currency}=context,{spent,remaining}=data;
  const money=useMoney();
  const rate=money.currency&&quote(money,currency,money.currency);
  const amount=spendText(spent,zh);
  const size=width<360?64:84;
  const compact=amount.length>8||width<360||fontScale>1.22;
  const over=remaining!==undefined&&remaining<0;
  return <View style={[depth.card,{backgroundColor:'#053D52',borderRadius:22,overflow:'hidden',padding:18,gap:14}]}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 360 210" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="4%" y1="97%" x2="96%" y2="4%">
            <Stop offset="0%" stopColor="#091D41"/><Stop offset="58%" stopColor="#073E5B"/><Stop offset="100%" stopColor="#087876"/>
          </LinearGradient>
        </Defs>
        <Rect width="360" height="210" fill={'url(#'+id+')'}/>
        <Path d="M158 210Q236 68 379 104V212" fill="#139C97" opacity=".23"/>
        <Path d="M233 210Q199 130 384 87V211" fill="#59D1BD" opacity=".09"/>
        <Path d="M202 210Q263 106 362 130" fill="none" stroke="#B6F3E6" strokeWidth=".8" opacity=".2"/>
      </Svg>
    </View>
    <View style={[common.row,{justifyContent:'space-between',gap:7}]}>
      <View style={{flex:1,gap:4}}>
        <T raw kind="label" style={{color:'#C9F3F5'}}>{zh?'已支出':'Total spent'} · {currencySign(currency)}</T>
        <T raw kind="heading" style={{fontSize:compact?26:34,lineHeight:compact?32:40,color:'#fff',
          letterSpacing:-.7,fontVariant:['tabular-nums']}}>{amount}</T>
        {!!spent&&rate&&rate.source!=='same'&&<T raw kind="small" style={{color:'#D7F4FC'}}>
          ≈ {amountText(money.currency!,spendText(Math.round(spent*rate.factor),zh))} · {rate.source==='manual'?(zh?'自定':'custom'):'ECB '+displayDate(money.table.date,zh?'zh':'en')}
        </T>}
      </View>
      {amount.length<11&&fontScale<1.4&&<Segments {...{size,data}}/>}
    </View>
    {!!book.limit&&<View style={{height:7,borderRadius:10,backgroundColor:'rgba(255,255,255,.19)'}}>
      <View style={{height:7,borderRadius:10,backgroundColor:over?'#FFB584':'#66EAD4',
        width:(Math.min(100,spent/book.limit*100)+'%') as `${number}%`}}/>
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel={zh?(book.limit?'修改支出上限':'设置支出上限'):(book.limit?'Edit spending limit':'Set spending limit')}
      onPress={onLimit} style={({pressed})=>[common.row,{minHeight:44,gap:7,opacity:pressed?.72:1,marginVertical:-6}]}>
      <View style={{flex:1,gap:3}}>
        <T raw kind="label" style={{color:over?'#FFD7B0':'#fff',fontSize:15,lineHeight:20}}>
          {remaining===undefined?(zh?'设置支出上限':'Set spending limit'):
            (zh?(over?'已超出 ':'剩余 '):(over?'Over by ':'Left '))+amountText(currency,spendText(Math.abs(remaining),zh))}
        </T>
        {book.limit?<T raw kind="small" style={{color:'#C5EBF9'}}>{zh?'总上限 ':'Limit '}{amountText(currency,spendText(book.limit,zh))}</T>:
          context.estimate?<T raw kind="small" style={{color:'#C5EBF9'}}>
            {zh?'预估 ':'Estimate '}{amountText(currency,context.estimate.map(v=>numberText(v,zh)).join('–'))}
          </T>:null}
      </View>
      <Icon name={book.limit?'chevron':'plus'} size={17} color="#fff"/>
    </Pressable>
  </View>;
}
