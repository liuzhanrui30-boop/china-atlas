import {currencySign,amountText} from './numberText';
import {displayDate} from './dateText';
import {useRef,useState} from 'react';
import {Platform,Pressable,TextInput,View} from 'react-native';
import {categories,expenseTitle,minorUnits,inputAmount,spendText,validateExpense,type Expense,type SpendingContext} from './spending';
import {useLanguage} from './language';
import {chinaDate,formatDate} from './planner';
import {realBookingDate} from './bookings';
import {useMoney} from './moneyStore';
import {quote,type MoneyCode} from './money';
import {documentReason,numberWarning} from './backupText';
import {expenseStyle} from './SpendingArt';
import {Button,Chip,common,GroupedList,Icon,ListRow,palette,Sheet,T} from './ui';

type Props={context:SpendingContext;expense?:Expense;close:()=>void;save:(item?:Expense)=>boolean};
export function ExpenseEditor({context,expense,close,save}:Props){
  const lang=useLanguage(),zh=lang==='zh';
  const {currency,people,days}=context;
  const today=chinaDate(),money=useMoney();
  const [date,pickDate]=useState(expense?.date??today);
  const day=days.find(d=>d.date===date);
  const original=expense?.original;
  const [unit,setUnit]=useState<MoneyCode>(original?.currency??(expense?currency:day?.local??currency));
  const [text,setText]=useState(expense?inputAmount(original?.amount??expense.amount):'');
  const [paid,setPaid]=useState('');
  const [title,setTitle]=useState(expense?.title??'');
  const [category,setCategory]=useState(expense?.category??'food');
  const [payer,setPayer]=useState(expense?.payer??1);
  const [members,setMembers]=useState(()=>expense?.members??Array.from({length:people},(_,i)=>i+1));
  const [dirty,markDirty]=useState(false);
  const [error,warn]=useState('');
  const [sheet,open]=useState<'date'|'people'|'discard'|'remove'>();
  const [custom,onCustom]=useState('');
  const id=useRef(expense?.id??('e-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)));
  const head=zh?(expense?'修改支出':'记一笔'):(expense?'Edit expense':'Add expense');
  const units=[...new Set([currency,day?.local,money.currency,unit].filter((u):u is MoneyCode=>!!u))];
  const amount=minorUnits(text);
  const rate=quote(money,unit,currency);
  const different=unit!==currency;
  const unchanged=!!expense&&original?.amount===amount&&original?.currency===unit;
  const auto=unchanged?expense.amount:amount&&rate?Math.round(amount*rate.factor):undefined;
  const base=different?(paid?minorUnits(paid):auto):amount;
  const source=paid?'entered':unchanged?original!.source:rate?.source==='manual'?'manual':money.table.date;
  const sourceText=source==='entered'?(zh?'手填':'Entered'):source==='manual'?(zh?'自定汇率':'Custom rate'):'ECB '+source;
  const known=new Set([...(expense?.members??[]),expense?.payer??1,...Array.from({length:people},(_,i)=>i+1)]);
  const roster=[...known].sort((a,b)=>a-b);
  const person=(n:number)=>zh?'同行者 '+n:'Traveller '+n;
  const reset=()=>{markDirty(true);warn('')};
  const cancel=()=>dirty?open('discard'):close();
  const failed=zh?'无法保存，请检查本机存储空间。':'Couldn’t save. Check device storage.';
  const alert=!!error&&<View accessibilityLiveRegion="polite"><T raw style={{fontSize:15,color:palette.warning}}>{error}</T></View>;
  const back=()=>{open(undefined);warn('')};
  function submit(){
    if(!amount)return warn(zh?'请输入大于零的金额，最多两位小数。':'Enter a positive amount with up to two decimals.');
    if(!base||!Number.isSafeInteger(base))return warn(zh?'请填写换算后的实际金额。':'Enter the amount in '+currencySign(currency)+'.');
    if(documentReason(title))return warn(numberWarning(zh));
    if(title.trim()&&!expenseTitle(title))return warn(zh?'请使用简短说明，不含网址或个人号码。':'Use a short label without links or personal numbers.');
    if(!members.length)return warn(zh?'请至少选择一位分摊者。':'Choose at least one person to split with.');
    const entry=validateExpense({id:id.current,date,category,title:title.trim()||undefined,payer,members,amount:base,
      ...(different?{original:{currency:unit,amount,source}}:{})},currency);
    if(!entry)return warn(zh?'请核对日期、金额与分摊者。':'Check the date, amount and people.');
    if(!save(entry))warn(failed);
  }
  if(sheet==='discard'||sheet==='remove'){
    const remove=sheet==='remove';
    return <Sheet title={zh?(remove?'删除这笔支出？':'放弃更改？'):remove?'Delete this expense?':'Discard changes?'} compact onClose={back}>
      {remove&&expense&&<T raw kind="card">{expense.title??expenseStyle[expense.category][lang]} · {amountText(currency,spendText(expense.amount,zh))}</T>}
      {remove&&<T raw kind="small">{zh?'将重新计算总额和分摊。':'Your total and splits will be recalculated.'}</T>}
      {alert}
      <Button icon="trash" onPress={()=>{if(remove){if(!save())warn(failed)}else close()}}>{zh?(remove?'删除支出':'放弃'):remove?'Delete expense':'Discard'}</Button>
      <Button mode="plain" onPress={back}>Cancel</Button>
    </Sheet>;
  }
  if(sheet==='date'){
    const change=(v:string)=>{reset();pickDate(v);if(!expense&&!text)setUnit(days.find(d=>d.date===v)?.local??currency);back()};
    return <Sheet title={zh?'支出日期':'Expense date'} compact onClose={back}>
      <Button mode="soft" icon="calendar" onPress={()=>change(today)}>{(zh?'今天 · ':'Today · ')+displayDate(today,lang)}</Button>
      <View style={{gap:8}}>
        <T raw kind="label">{zh?'其他日期':'Another date'}</T>
        <View style={{...common.wrap,gap:8}}>
          <TextInput value={custom} accessibilityLabel={zh?'支出日期':'Expense date'} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={palette.muted}
            onChangeText={s=>onCustom(s.replace(/[^0-9-]/g,''))} style={[common.input,{flex:1,width:0,minWidth:123,fontSize:16,backgroundColor:palette.paper}]}/>
          <Button mode="plain" disabled={!realBookingDate(custom)} onPress={()=>change(custom)}>{zh?'使用':'Use date'}</Button>
        </View>
      </View>
      <GroupedList>{days.map((d,i)=><ListRow key={d.date} icon={d.date===date?'done':'calendar'} title={d.name}
        subtitle={(zh?'第 '+(i+1)+' 天':'Day '+(i+1))+' · '+displayDate(d.date,lang)} onPress={()=>change(d.date)}/>)}</GroupedList>
    </Sheet>;
  }
  if(sheet==='people'){
    return <Sheet title={zh?'分摊方式':'Split expense'} compact onClose={back}>
      <T raw kind="card">{zh?'谁先付的钱？':'Who paid?'}</T>
      <View style={common.wrap}>{roster.map(n=><Chip key={n} label={person(n)} selected={payer===n} onPress={()=>{reset();setPayer(n)}}/>)}</View>
      <T raw kind="card">{zh?'谁来均摊？':'Who shares this cost?'}</T>
      <View style={[common.wrap,{gap:12}]}>
        <Button mode="plain" onPress={()=>{reset();setMembers(Array.from({length:people},(_,i)=>i+1))}}>{zh?'全组':'Everyone'}</Button>
        <Button mode="plain" onPress={()=>{reset();setMembers([payer])}}>{zh?'仅付款人':'Payer only'}</Button>
      </View>
      <View style={common.wrap}>{roster.map(n=><Chip key={n} label={person(n)} selected={members.includes(n)}
        disabled={members.length===1&&members.includes(n)} onPress={()=>{
          reset();setMembers(members.includes(n)?members.filter(m=>m!==n):[...members,n].sort((a,b)=>a-b));
        }}/>)}</View>
      <Button icon="check" onPress={back}>Done</Button>
    </Sheet>;
  }
  return <Sheet title={head} compact onClose={cancel} footer={<>
      {alert}
      <Button onPress={submit} style={{alignSelf:'stretch',minHeight:50}} icon="check">{zh?'保存支出':'Save expense'}</Button>
  </>}>
    <View style={{gap:8,padding:12,borderRadius:22,backgroundColor:palette.paper}}>
      <View style={[common.row,{gap:12}]}>
        <T raw kind="card" style={{color:palette.accent}}>{currencySign(unit)}</T>
        <TextInput value={text} onChangeText={v=>{reset();setText(v);setPaid('')}} maxLength={13} inputMode="decimal" autoComplete="off"
          placeholder="0.00" accessibilityLabel={zh?'支出金额':'Expense amount'} placeholderTextColor={palette.muted}
          style={{minWidth:0,width:0,flex:1,minHeight:52,color:palette.ink,fontSize:text.length>9?20:34,fontWeight:'600',fontVariant:['tabular-nums'],textAlign:'right'}}/>
      </View>
      {units.length>1&&<View style={common.wrap}>{units.map(u=><Chip key={u} label={currencySign(u)} selected={unit===u} onPress={()=>{if(u!==unit){reset();setUnit(u);setPaid('')}}}/>)}</View>}
      {different&&<>
        <T raw kind="small">{auto?(zh?'折合约 ':'About ')+amountText(currency,spendText(auto,zh))+' · '+(unchanged?(zh?'原记录':'Saved value'):rate?.source==='manual'?(zh?'自定汇率':'Custom rate'):'ECB '+displayDate(money.table.date,lang)):
          (zh?'按账单填写折合金额。':'Use the amount on your statement.')}</T>
        <TextInput value={paid} onChangeText={v=>{reset();setPaid(v)}} maxLength={13} inputMode="decimal" autoComplete="off"
          placeholderTextColor={palette.muted} accessibilityLabel={(zh?'折合金额 ':'Equivalent in ')+currencySign(currency)}
          placeholder={currencySign(currency)+(auto?(zh?' 手动修正（选填）':' override (optional)'):(zh?' 折合金额':' equivalent'))}
          style={[common.input,{minWidth:0,width:'100%',fontSize:16}]}/>
        <T raw kind="small">{(zh?'入账金额固定':'Fixed when saved')+(base?' · '+sourceText:'')}</T>
      </>}
    </View>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      {categories.map(k=>{
        const c=expenseStyle[k],selected=k===category;
        return <Pressable key={k} accessibilityRole="button" aria-pressed={selected} onPress={()=>{reset();setCategory(k)}}
          style={({pressed})=>[{flexGrow:1,flexBasis:'30%',borderRadius:16,minHeight:62,alignItems:'center',justifyContent:'center',
            gap:4,paddingHorizontal:3,paddingVertical:8,backgroundColor:selected?palette.accentFill:palette.paper},pressed&&{opacity:.72}]}>
          <Icon name={c.icon} color={selected?palette.onPhoto:c.ink}/>
          <T raw kind="label" style={{color:selected?palette.onPhoto:palette.ink,textAlign:'center'}}>{c[lang]}</T>
        </Pressable>;
      })}
    </View>
    <GroupedList>
      <ListRow icon="calendar" title={date===today?zh?'今天':'Today':formatDate(date,true,lang)}
        subtitle={date+(day?' · '+day.name:'')} onPress={()=>{onCustom(date);open('date')}}/>
      {roster.length>1&&<ListRow icon="people" title={(zh?'付款人 · ':'Paid by ')+person(payer)}
        subtitle={zh?members.length+' 人均摊':'Split between '+members.length} onPress={()=>open('people')}/>}
    </GroupedList>
    <TextInput value={title} onChangeText={v=>{reset();setTitle(v)}} autoComplete="off" maxLength={48}
      placeholder={zh?'备注（选填），如午餐':'Label (optional), e.g. noodles'} accessibilityLabel={zh?'支出备注':'Expense label'}
      placeholderTextColor={palette.muted} style={[common.input,{minWidth:0,width:'100%',backgroundColor:palette.paper,fontSize:16}]}/>

    {expense&&<Button mode="plain" icon="trash" onPress={()=>{warn('');open('remove')}}>{zh?'删除支出':'Delete expense'}</Button>}
    <T raw kind="small">{Platform.OS==='android'?(zh?'可随行程备份。请勿填写银行卡、收据号码或证件信息。':'May be backed up with your trip. Leave out card numbers, receipt codes and personal IDs.'):
      zh?'支出备注默认仅存于本机。不填写银行卡、收据号码或证件信息。':'Expense labels are local by default. Leave out card numbers, receipt codes and personal IDs.'}</T>
  </Sheet>;
}
