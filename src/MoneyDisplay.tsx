import {currencySign} from './numberText';
import {displayDate} from './dateText';
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {type Band} from './estimate';
import {CurrencySettings} from './CurrencySettings';
import {convertedText,dailyRange,dailyText,quote,isCurrency,type MoneyCode} from './money';
import {useMoney} from './moneyStore';
import {rateAge} from './rates';
import {useLanguage} from './language';
import {money} from './regionBudget';
import {common,Icon,palette,T} from './ui';

export function conversion(state:ReturnType<typeof useMoney>,currency:string,total:Band,zh:boolean){
  const amount=convertedText(state,currency,total,zh);
  if(!amount||!state.currency||!isCurrency(currency))return;
  const custom=quote(state,currency,state.currency)?.source==='manual';
  const old=!custom&&(state.stale||rateAge(state.table)>7);
  return {old,text:amount+(custom?(zh?' · 自定':' · custom'):old?(zh?' · 缓存':' · older rate'):'')};
}

export function Converted({currency='CNY',total}:{currency?:string;total:Band}){
  const value=conversion(useMoney(),currency,total,useLanguage()==='zh');
  if(!value)return null;
  return <T raw kind="small" style={{color:value.old?palette.warning:palette.soft,fontWeight:'500',fontVariant:['tabular-nums']}}>
    {value.text}
  </T>;
}

export function MoneyDisplay({currency='CNY',total,days,people=1,compact=false}:{
  currency?:MoneyCode;total?:Band;days?:number;people?:number;compact?:boolean;
}){
  const state=useMoney(),zh=useLanguage()==='zh';
  const [open,settings]=useState(false);
  const home=state.currency;
  const amount=total&&home&&convertedText(state,currency,total,zh);
  const source=home&&quote(state,currency,home)?.source;
  const manual=source==='manual',old=source==='ecb'&&(rateAge(state.table)>7||state.stale);
  const daily=total&&days?dailyRange(total,days,people):undefined;
  const dailyAmount=daily&&total&&days&&(dailyText(state,currency,total,days,people,zh)??money(currency,daily,zh));
  const action=zh?'显示其他币种':'Show in my currency';
  const label=home&&home!==currency&&!source?(zh?'填写 '+currencySign(home)+' 汇率':'Set a '+currencySign(home)+' rate'):
    home?(zh?'预算币种 · ':'Display currency · ')+currencySign(home):action;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={amount||undefined} onPress={()=>settings(true)}
      style={({pressed})=>[common.row,{minHeight:44,gap:8,borderRadius:16,paddingHorizontal:compact?0:12,
        paddingVertical:compact?4:12,backgroundColor:pressed?palette.tint:compact?'transparent':palette.pale}]}>
      <Icon name="switch" size={17}/>
      <View style={{flex:1,gap:3}}>
        <T raw kind="label" style={{fontSize:amount?16:15,lineHeight:21,color:amount?palette.ink:palette.accent}}>{amount||label}</T>
        {!!dailyAmount&&<T raw kind="small">{dailyAmount}{zh?' / 人 / 天':' per person/day'}</T>}
        {home&&home!==currency&&source&&<T raw kind="small" style={old?{color:palette.warning}:undefined}>
          {manual?(zh?'自定汇率':'Custom rate'):
            (old?(zh?'较早数据 · ':'Older rate · '):'')+'ECB · '+displayDate(state.table.date,zh?'zh':'en')}
        </T>}
      </View>
      <Icon name="down" size={15}/>
    </Pressable>
    {open&&<CurrencySettings local={currency} close={()=>settings(false)}/>}
  </>;
}
