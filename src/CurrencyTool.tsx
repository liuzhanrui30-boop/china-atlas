import {numberText,currencySign,amountText} from './numberText';
import {useState} from 'react';
import {Pressable,TextInput,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {CurrencyPicker,CurrencySettings,RateSource,RefreshRate} from './CurrencySettings';
import {useMoney} from './moneyStore';
import {currencyName,localCurrencies,quote,type MoneyCode,type LocalCurrency} from './money';
import {Button,common,Icon,palette,Panel,Sheet,T} from './ui';

const prices:[string,number,number?][]=[
  ['Coffee',18,25],['Metro ride',4,7],['Bowl of noodles',25,35],['Taxi starting fare',14],
  ['Casual sit-down meal',60,100],['Beijing–Shanghai rail, second class',553],
];
function print(value:number,unit:MoneyCode,zh:boolean){
  const places=['JPY','KRW','VND','IDR'].includes(unit)?0:2;
  return value>0&&value<.01?'<0.01':numberText(value,zh,{maximumFractionDigits:value<1?2:places});
}

export function CurrencyTool(){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const state=useMoney();
  const [local,at]=useState<LocalCurrency>('CNY');
  const [choice,select]=useState<MoneyCode>();
  const home=choice??(state.currency&&state.currency!==local?state.currency:'USD');
  const [input,set]=useState<{side:'local'|'home';value:string}>({side:'local',value:'100'});
  const [modal,open]=useState<'local'|'home'|'settings'>();
  const close=()=>open(undefined);
  const from=input.side==='local'?local:home,to=input.side==='local'?home:local;
  const rate=quote(state,from,to);
  const n=Number(input.value);
  const amount=rate&&input.value!==''&&Number.isFinite(n)?n*rate.factor:undefined;
  const output=amount===undefined?'':amount>0&&amount<.01?String(Number(amount.toPrecision(3))):amount.toFixed(2);
  const daily=quote(state,'CNY',home);
  const amountField=(side:'local'|'home',unit:MoneyCode)=>{
    const active=side===input.side;
    return <View style={[common.row,{padding:12,gap:8,borderRadius:16,backgroundColor:active?palette.tint:palette.pale}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={(side==='local'?(zh?'当地货币':'Local currency'):(zh?'换算货币':'Convert to'))+' · '+currencySign(unit)}
        onPress={()=>open(side)} style={[common.row,{gap:8,minHeight:48,paddingHorizontal:4}]}>
        <T raw kind="card" style={{fontSize:17}}>{currencySign(unit)}</T><Icon name="down" size={15}/>
      </Pressable>
      <View style={{flex:1,gap:2}}>
        <TextInput accessibilityLabel={currencySign(unit)+' '+t('Amount')} keyboardType="decimal-pad" maxLength={14}
          value={active?input.value:output} selectTextOnFocus placeholder={rate?'0':'—'} placeholderTextColor={palette.muted}
          onChangeText={value=>{
            const normalized=value.normalize('NFKC').replace(',','.');
            if(/^\d{0,10}(?:\.\d{0,2})?$/.test(normalized))set({side,value:normalized});
          }}
          style={{textAlign:'right',fontSize:(active?input.value:output).length>9?17:22,lineHeight:31,minHeight:44,
            fontWeight:'600',color:active?palette.accent:palette.ink,fontVariant:['tabular-nums']}}/>
        <T raw kind="small" style={{textAlign:'right'}}>{currencyName(unit,lang)}</T>
      </View>
    </View>;
  };
  if(modal==='home')return <CurrencyPicker omit={local} value={home} close={close} choose={code=>{select(code);close()}}/>;
  if(modal==='local')return <Sheet title={zh?'当地货币':'Local currency'} onClose={close} compact>
    {localCurrencies.map(c=><Button key={c} mode={local===c?'primary':'outline'} onPress={()=>{
      if(c===home)select(c==='CNY'?'USD':'CNY');at(c);close();
    }}>{currencySign(c)+' · '+currencyName(c,lang)}</Button>)}
  </Sheet>;
  if(modal==='settings')return <CurrencySettings local={local} initial={home} close={()=>{select(undefined);close()}}/>;
  return <>
    <Panel style={{gap:12}}>
      <T raw kind="small">{zh?'任意一栏均可输入。点击币种切换。':'Type in either field. Tap a code to change currency.'}</T>
      {amountField('local',local)}
      {amountField('home',home)}
      <View style={common.wrap}>{[20,50,100,500].map(value=>
        <Button key={value} mode="soft" onPress={()=>set({side:'local',value:String(value)})}>
          {amountText(local,numberText(value,zh))}
        </Button>)}</View>
      {rate?.source==='ecb'?<>
        <RateSource/>
        <RefreshRate/>
      </>:<T raw kind="small">{rate?(zh?'使用本机自定汇率。':'Using a rate saved on this device.'):
        (zh?'此组合暂无参考汇率，请手填。':'No reference rate for this pair. You can enter one.')}</T>}
      <Button mode="plain" icon="settings" style={{alignSelf:'stretch'}} onPress={()=>open('settings')}>
        {!rate?(zh?'填写汇率':'Set a rate'):home===state.currency?(zh?'币种及自定汇率':'Currency & custom rate'):(zh?'在预算中显示 '+currencySign(home):'Use '+currencySign(home)+' in budgets')}
      </Button>
    </Panel>
    <Panel><T kind="card">Everyday prices in China</T>
      {prices.map(([name,lo,hi])=><View key={name} style={[common.row,{justifyContent:'space-between',alignItems:'flex-start',gap:8}]}>
        <T style={{flex:1}}>{name}</T>
        <View style={{maxWidth:'58%',alignItems:'flex-end',gap:3}}>
          <T raw kind="label" style={{fontSize:15}}>¥{lo}{hi?'–'+hi:''}</T>
          {daily&&home!=='CNY'&&<T raw kind="small" style={{textAlign:'right'}}>
            ≈ {amountText(home,print(lo*daily.factor,home,zh))}{hi?'–'+print(hi*daily.factor,home,zh):''}
          </T>}
        </View>
      </View>)}
      <T kind="small">Typical examples in RMB. Prices vary by city, venue and train.</T>
      {daily?.source==='manual'&&<T raw kind="small">{zh?'使用人民币自定汇率。':'Uses your custom yuan rate.'}</T>}
      {local!=='CNY'&&daily?.source==='ecb'&&<RateSource compact/>}
    </Panel>
  </>;
}
