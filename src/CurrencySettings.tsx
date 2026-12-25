import {currencySign} from './numberText';
import {openLink} from './externalLink';
import {useState} from 'react';
import {Pressable,TextInput,View} from 'react-native';
import {type MoneyCode,currencies,currencyName,favorites,parseRate,quote,rateValue,withManual} from './money';
import {displayDate} from './dates';
import {ecbPage,publishedCodes,rateAge} from './rates';
import {refreshRates,saveMoney,useMoney} from './moneyStore';
import {useLanguage} from './language';
import {Button,common,GroupedList,Icon,ListRow,palette,Panel,Sheet,T} from './ui';

export function CurrencyPicker({value,choose,close,off,omit}:{
  value?:MoneyCode;choose:(code:MoneyCode)=>void;close:()=>void;off?:()=>void;omit?:MoneyCode;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const [term,search]=useState('');
  const key=term.trim().toLocaleLowerCase();
  const list=currencies.filter(c=>c!==omit&&(!key||[c,currencyName(c,lang),currencyName(c,'en')].join(' ').toLocaleLowerCase().includes(key)));
  const top=key?[]:favorites.filter(c=>c!==omit);
  const commonOptions=top.filter(c=>list.includes(c));
  const others=list.filter(c=>!commonOptions.includes(c));
  const section=(codes:MoneyCode[])=><GroupedList>{codes.map(code=>{
    const name=currencyName(code,lang),selected=value===code;
    return <Pressable key={code} accessibilityRole="button" accessibilityLabel={currencySign(code)} accessibilityHint={name} aria-pressed={selected}
      style={({pressed})=>[common.row,{minHeight:52,paddingVertical:12,paddingHorizontal:12,
        backgroundColor:pressed||selected?palette.tint:palette.paper}]}
      onPress={()=>choose(code)}>
      <T kind="label" raw style={{width:46,fontSize:16,lineHeight:21}}>{currencySign(code)}</T>
      {name!==code&&<T raw style={{color:palette.ink,fontSize:16,lineHeight:22,flex:1}}>{name}</T>}
      {!publishedCodes.some(c=>c===code)&&<T raw kind="small">{zh?'手填':'Manual'}</T>}
      {selected&&<Icon name="check" size={18}/>}
    </Pressable>;
  })}</GroupedList>;
  return <Sheet title={off?(zh?'预算显示币种':'Show prices in'):(zh?'选择货币':'Choose currency')} onClose={close} compact>
    <View style={[common.row,{paddingHorizontal:12,borderRadius:16,backgroundColor:palette.paper,gap:8}]}>
      <Icon name="search" color={palette.muted}/>
      <TextInput style={{minHeight:48,flex:1,fontSize:16,color:palette.ink}} value={term} onChangeText={search}
        autoComplete="off" autoCorrect={false} autoCapitalize="characters" maxLength={45} placeholderTextColor={palette.muted}
        accessibilityLabel={zh?'搜索货币':'Find a currency'} placeholder={zh?'搜索货币或代码':'Currency name or code'}/>
    </View>
    {off&&!key&&<GroupedList><ListRow icon="globe" title={zh?'只显示当地币种':'Local prices only'} onPress={off}/></GroupedList>}
    {!!commonOptions.length&&section(commonOptions)}
    {!!others.length&&<>
      {!key&&<T raw kind="label">{zh?'更多货币':'More currencies'}</T>}
      {section(others)}
    </>}
    {!list.length&&<T raw>{zh?'试试三位货币代码，如 USD。':'Try a three-letter code like USD.'}</T>}
  </Sheet>;
}

export function RateSource({compact=false}:{compact?:boolean}){
  const lang=useLanguage(),zh=lang==='zh';
  const {table,checked,stale}=useMoney();
  const old=rateAge(table)>7||rateAge(table)<0;
  const mark=old?(zh?'较早数据':'Older data'):stale?(zh?'缓存':'Cached'):checked?(zh?'已更新':'Downloaded'):(zh?'内置':'Offline copy');
  return <View style={{gap:4}}>
    <T raw kind="small" style={old||stale?{color:palette.warning}:undefined}>
      {zh?'欧洲央行 · ':'ECB · '}{displayDate(table.date,lang)} · {mark}
    </T>
    {!compact&&<T raw kind="small">{zh?'由欧洲央行免费公布的欧元参考数据交叉换算，仅供估算。以交易时的实际汇率和手续费为准。':
      'Calculated from the ECB’s free euro reference rates. For planning only. Your bank’s rate and fees can differ.'}</T>}
  </View>;
}

export function RefreshRate(){
  const zh=useLanguage()==='zh';
  const [busy,working]=useState(false),[message,notice]=useState('');
  async function refresh(){
    if(busy)return;
    working(true);notice('');
    const status=await refreshRates();
    working(false);
    notice(status==='ok'?(zh?'已核对最新发布的参考表。':'Checked the latest published table.'):
      status==='volatile'?(zh?'本次可用，未能保存到本机。':'Available now. Device storage is unavailable.'):
      status==='stale'?(zh?'数据源暂不可用，已保留缓存。':'Provider unavailable. Showing a dated copy.'):
      (zh?'暂时无法更新，继续使用显示日期的数据。':'Couldn’t update. Using the dated rates above.'));
  }
  return <>
    <View style={common.wrap}>
      <Button mode="soft" icon="reload" onPress={refresh} disabled={busy}>
        {busy?(zh?'更新中…':'Updating…'):(zh?'更新汇率':'Update rates')}
      </Button>
      <Button mode="plain" icon="external" onPress={()=>openLink(ecbPage).catch(()=>notice(zh?'暂时不能打开链接。':'Link unavailable.'))}>
        {zh?'欧洲央行':'ECB source'}
      </Button>
    </View>
    {!!message&&<View accessibilityLiveRegion="polite"><T raw kind="small">{message}</T></View>}
  </>;
}

export function CurrencySettings({local='CNY',close,initial}:{
  local?:MoneyCode;close:()=>void;initial?:MoneyCode;
}){
  const lang=useLanguage(),zh=lang==='zh',state=useMoney();
  const [target,choose]=useState<MoneyCode|undefined>(initial??state.currency);
  const [pick,picker]=useState(!target);
  const [amount,edit]=useState<string>();
  const [error,warn]=useState('');
  const [volatile,mark]=useState(false);
  const pair=target&&quote(state,target,local);
  const custom=amount??(pair?.source==='manual'?rateValue(pair.factor):'');
  const override=custom?parseRate(custom):undefined;
  const effective=target&&quote(withManual(state,local,target,override),target,local);
  function save(code?:MoneyCode){
    if(code&&code!==local&&custom&&!override)return warn(zh?'请填写大于零的有效数字，最多八位小数。':'Enter a positive rate with up to eight decimals.');
    if(code&&code!==local&&!effective)return warn(zh?'该组合需要手填汇率。':'Add your rate for this pair.');
    const next=code?withManual(state,local,code,override):state;
    if(!saveMoney({...next,currency:code})){mark(true);return;}
    close();
  }
  if(volatile)return <Sheet title={zh?'仅本次有效':'For this session'} onClose={close} compact>
    <T raw>{zh?'本机存储不可用，重新打开后请再次选择。':'Storage is unavailable. Choose a currency again if you reopen the app.'}</T>
    <Button onPress={close}>{zh?'知道了':'Got it'}</Button>
  </Sheet>;
  if(pick||!target)return <CurrencyPicker value={target} choose={v=>{edit(undefined);choose(v);picker(false);warn('')}}
    close={target?()=>picker(false):close} off={()=>save()}/>;
  return <Sheet title={zh?'预算显示币种':'Show prices in'} onClose={close} compact footer={<>
      {!!error&&<View accessibilityLiveRegion="polite"><T raw style={{color:palette.warning}}>{error}</T></View>}
      <Button icon="check" onPress={()=>save(target)} style={{minHeight:48,alignSelf:'stretch'}}>{zh?'使用 '+currencySign(target):'Use '+currencySign(target)}</Button>
  </>}>
    <GroupedList>
      <ListRow icon="globe" title={currencySign(target)+' · '+currencyName(target,lang)} onPress={()=>picker(true)}/>
    </GroupedList>
    {target!==local&&<Panel style={{gap:12}}>
      <T raw kind="label">{custom?(zh?'自定汇率':'Your rate'):(zh?'参考换算':'Reference conversion')}</T>
      {!!effective&&<T raw kind="heading" style={{fontSize:22,lineHeight:30,fontVariant:['tabular-nums']}}>
        1 {currencySign(target)} {effective.source==='ecb'?'≈':'='} {Number(effective.factor.toPrecision(6))} {currencySign(local)}
      </T>}
      {!custom&&effective&&<RateSource/>}
      {!effective&&!custom&&<T raw>{zh?'该组合没有参考汇率，请按自己的报价填写。':'No reference rate for this pair. Enter your own quote below.'}</T>}
      <View style={{gap:8}}>
        <T raw kind="label" style={{color:palette.soft,fontSize:15}}>{zh?'每 1 '+currencySign(target)+' 兑换多少 '+currencySign(local):'Enter '+currencySign(local)+' per 1 '+currencySign(target)}</T>
        <TextInput value={custom} onChangeText={v=>{edit(v);warn('')}} keyboardType="decimal-pad" maxLength={18}
          accessibilityLabel={zh?'自定汇率':'Custom rate'} placeholder={effective?(zh?'选填，留空用参考值':'Optional override'):(zh?'请填写汇率':'Rate required')}
          placeholderTextColor={palette.muted} style={[common.input,{minHeight:48,fontSize:17}]}/>
        {!!custom&&<Button mode="plain" onPress={()=>{edit('');warn('')}}>{zh?'移除自定汇率':'Clear custom rate'}</Button>}
      </View>
      {!custom&&effective&&<RefreshRate/>}
    </Panel>}
    <T raw kind="small">{zh?'保留当地标价，在支持的预算旁显示换算结果。此偏好可随行程备份。':
      'Local prices stay visible. A second estimate appears where a rate is available. Trip backup includes this setting.'}</T>

  </Sheet>;
}
