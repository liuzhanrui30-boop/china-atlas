import {currencySign,amountText} from './numberText';
import {displayDate} from './dateText';
import {useState,type ReactNode} from 'react';
import {Platform,Pressable,TextInput,View} from 'react-native';
import {categories,inputAmount,maxExpenses,minorUnits,spendText,totals,type Expense,type SpendingContext} from './spending';
import {ExpenseEditor} from './ExpenseEditor';
import {expenseStyle,SpendSummary} from './SpendingArt';
import {useLanguage} from './language';
import {chinaDate} from './planner';
import {Button,common,Icon,Panel,palette,Sheet,T} from './ui';

type Props={context:SpendingContext;onClose:()=>void;top?:ReactNode};
export function SpendingSheet({context,onClose,top}:Props){
  const lang=useLanguage(),zh=lang==='zh';
  const {book,currency,people,commit}=context;
  const [view,show]=useState<'limit'|'split'|'edit'>();
  const [editId,choose]=useState<string>();
  const [error,warn]=useState('');
  const [input,change]=useState('');
  const [breakdown,expand]=useState(false);
  const [max,more]=useState(12);
  const {entries,limit}=book;
  const failed=zh?'无法保存，请检查本机存储空间。':'Couldn’t save. Check device storage.';
  const data=totals(book,people),{spent,groups,rows,transfers}=data;
  const close=()=>{warn('');show(undefined)};
  const edit=(item?:Expense)=>{choose(item?.id);show('edit')};
  const person=(id:number)=>zh?'同行者 '+id:'Traveller '+id;
  if(view==='edit')return <ExpenseEditor context={context} expense={entries.find(e=>e.id===editId)}
    close={close} save={item=>{
      const all=item?editId?entries.map(e=>e.id===editId?item:e):[item,...entries]:entries.filter(e=>e.id!==editId);
      if(!commit({...book,entries:all}))return false;
      close();return true;
    }}/>;
  if(view==='limit'){
    const value=minorUnits(input);
    const saveLimit=(limit?:number)=>{if(commit({limit,entries}))close();else warn(failed)};
    return <Sheet compact title={zh?'支出上限':'Spending limit'} onClose={close}>
      <T raw kind="small">{zh?'整趟行程全组的上限。只用于本机提醒，不会改变行程估算。':'For the whole group and trip. Your itinerary estimate stays separate.'}</T>
      <View style={common.row}>
        <T raw kind="card">{currencySign(currency)}</T>
        <TextInput inputMode="decimal" accessibilityLabel={zh?'支出上限':'Spending limit'} value={input}
          placeholder="0.00" maxLength={13} placeholderTextColor={palette.muted}
          style={[common.input,{minWidth:0,width:0,flex:1,minHeight:54,backgroundColor:palette.paper,fontSize:22,textAlign:'right'}]}
          onChangeText={v=>{change(v);warn('')}}/>
      </View>
      {!!value&&value<spent&&<T raw style={{color:palette.warning}}>{zh?'已超出 ':'Already over by '}{amountText(currency,spendText(spent-value,zh))}</T>}
      {!!error&&<T raw style={{color:palette.warning}}>{error}</T>}
      <Button icon="check" style={{alignSelf:'stretch'}} onPress={()=>value?saveLimit(value):warn(zh?'请填写大于零的金额。':'Enter a positive amount with up to two decimals.')}>{zh?'保存上限':'Save limit'}</Button>
      {!!limit&&<Button mode="plain" icon="trash" onPress={()=>saveLimit()}>{zh?'移除上限':'Remove limit'}</Button>}
    </Sheet>;
  }
  if(view==='split')return <Sheet compact title={zh?'分摊明细':'Split costs'} onClose={close}>
    <T raw kind="small">{zh?'根据本机全部支出计算。仅供核对，不会转账，也没有扣除成员间已完成的转账。':
      'Based on all expenses on this device. No money moves here. Any repayments already made are not deducted.'}</T>
    {rows.length>people&&<T raw style={{color:palette.warning}}>
      {zh?'部分支出包含之前的同行者。为保留原记录，这里仍按当时的人数分摊。':'Earlier travellers still appear where they shared a cost. Edit the original expenses to change a split.'}
    </T>}
    <Panel>
      <T raw kind="card">{zh?'建议转给谁':'Suggested repayments'} · {currencySign(currency)}</T>
      {transfers.length?transfers.map(({from,to,amount})=><View key={from+'-'+to} style={[common.wrap,{alignItems:'center',justifyContent:'space-between'}]}>
        <T raw style={{fontSize:15}}>{person(from)}{zh?' 转给 ':' pays '}{person(to)}</T>
        <T raw kind="card" style={{fontVariant:['tabular-nums'],color:palette.accent}}>{spendText(amount,zh)}</T>
      </View>):<T raw>{zh?'分摊已平衡。':'Each person paid their share.'}</T>}
    </Panel>
    <T raw kind="card">{zh?'每人明细':'Per traveller'}</T>
    {rows.map(r=><Panel key={r.id} style={{gap:8,padding:12}}>
      <View style={[common.wrap,{alignItems:'center',justifyContent:'space-between'}]}>
        <T raw kind="card">{person(r.id)}</T>
        <T raw kind="label" style={{color:r.net>=0?palette.success:palette.warning}}>
          {r.net?(zh?(r.net>0?'应收 ':'应付 '):r.net>0?'Gets back ':'Owes ')+spendText(Math.abs(r.net),zh):(zh?'已平衡':'Balanced')}
        </T>
      </View>
      <T raw kind="small">{zh?'已付 ':'Paid '}{spendText(r.paid,zh)} · {zh?'分摊 ':'Share '}{spendText(r.share,zh)}</T>
    </Panel>)}
    <Button mode="soft" icon="check" onPress={close}>Done</Button>
  </Sheet>;
  const ordered=[...entries].sort((a,b)=>b.date.localeCompare(a.date));
  const today=chinaDate();
  const showLimit=()=>{change(limit?inputAmount(limit):'');show('limit')};
  return <Sheet title={top?'Trip budget':zh?'旅行支出':'Spending'} onClose={onClose}>
    {top}
    <SpendSummary {...{context,data}} onLimit={showLimit}/>
    <View style={[common.wrap,{gap:8}]}>
      {entries.length<maxExpenses?<Button icon="plus" style={{flex:1,minWidth:139,minHeight:50}} onPress={()=>edit()}>{zh?'记一笔':'Add expense'}</Button>:
        <T raw kind="small">{zh?'记录已满，可编辑已有支出。':'Expense limit reached. You can still edit saved entries.'}</T>}
      {rows.length>1&&!!entries.length&&<Button mode="soft" icon="people" style={{minHeight:50}} onPress={()=>show('split')}>{zh?'分摊':'Split costs'}</Button>}
    </View>
    {!entries.length?<T raw kind="small">{zh?'行前和途中支付的费用，每笔只记一次。':
      'Record each payment once, including prepaid expenses.'}</T>:<>
      <Panel style={{gap:8,paddingVertical:8}}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:breakdown}} aria-expanded={breakdown} onPress={()=>expand(!breakdown)} style={[common.row,{minHeight:46}]}>
          <T raw kind="card" style={{flex:1,fontSize:16}}>{zh?'按类别查看':'By category'}</T>
          <Icon name={breakdown?'up':'down'} size={17}/>
        </Pressable>
        {breakdown&&categories.filter(k=>groups[k]).sort((a,b)=>groups[b]-groups[a]).map(k=>
          <View key={k} style={[common.row,{paddingBottom:8}]}>
            <View style={{width:12,height:12,borderRadius:999,backgroundColor:expenseStyle[k].color}}/>
            <T raw style={{flex:1,fontSize:15}}>{expenseStyle[k][lang]} · {Math.round(groups[k]/spent*100)}%</T>
            <T raw kind="label" style={{color:palette.ink,fontSize:15}}>{spendText(groups[k],zh)}</T>
          </View>)}
      </Panel>
      {ordered.slice(0,max).map((e,i)=>{
        const c=expenseStyle[e.category];
        return <View key={e.id} style={{gap:8}}>
          {ordered[i-1]?.date!==e.date&&<View style={[common.wrap,{justifyContent:'space-between',alignItems:'center'}]}>
            <T raw kind="label" style={{color:palette.soft}}>
              {e.date===today?(zh?'今天 · ':'Today · '):''}{displayDate(e.date,lang)}
            </T>
            <T raw kind="label" style={{color:palette.soft}}>{amountText(currency,spendText(data.byDate.get(e.date)!,zh))}</T>
          </View>}
          <Pressable accessibilityRole="button" onPress={()=>edit(e)}
            style={({pressed})=>[common.row,{gap:12,padding:12,borderRadius:16,backgroundColor:pressed?palette.tint:palette.paper}]}>
            <View style={{height:37,width:37,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:c.fill}}>
              <Icon name={c.icon} size={18} color={c.ink}/>
            </View>
            <View style={{flex:1,gap:3}}>
              <View style={[common.wrap,{alignItems:'center',justifyContent:'space-between',gap:8}]}>
                <T raw kind="card" style={{fontSize:16,lineHeight:21,flexShrink:1}}>{e.title??c[lang]}</T>
                <T raw kind="card" style={{fontSize:16,lineHeight:21,fontVariant:['tabular-nums']}}>{spendText(e.amount,zh)}</T>
              </View>
              {(e.title||rows.length>1||e.original)&&<T raw kind="small">{[e.title&&c[lang],rows.length>1&&person(e.payer),e.original&&amountText(e.original.currency,spendText(e.original.amount,zh))].filter(Boolean).join(' · ')}</T>}
            </View>
            <Icon name="chevron" size={15} color={palette.muted}/>
          </Pressable>
        </View>;
      })}
      {entries.length>max&&<Button mode="soft" icon="down" onPress={()=>more(max+24)}>{zh?'查看更多':'Show more'}</Button>}
    </>}
    <View style={[common.row,{gap:8}]}>
      <Icon name="lock" size={15} color={palette.muted}/>
      <T raw kind="small" style={{flex:1}}>{Platform.OS==='android'?(zh?'可随行程备份，不随旅伴同步或分享。':'Android may back up expenses. Sharing and team sync exclude them.'):
        zh?'可随行程备份，不随行程分享或旅伴同步。':'Included in trip backup. Excluded from sharing and team sync.'}</T>
    </View>
  </Sheet>;
}
