import {numberText,currencySign,amountText} from './numberText';
import {displayDate} from './dateText';
import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,TextInput,useWindowDimensions,View} from 'react-native';
import {cities,type Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import {budgets,defaultPreferences,templatePreferences,tripRoute} from './planner';
import {groupLabel,Stepper} from './CostSummary';
import {TravelDates} from './TravelDates';
import {money} from './regionBudget';
import {useMoney} from './moneyStore';
import {MoneyDisplay,Converted} from './MoneyDisplay';
import {type MoneyCode,quote,dailyText,dailyRange} from './money';
import {rateAge} from './rates';
import {StopArt} from './StopArt';
import {baseName,regionalDays,regionalGuide,routeBases,visitName} from './regionPlan';
import {routeCover} from './routeCover';
import {findRoutes,type FinderInput,type RouteMatch} from './routeFinder';
import {Button,common,Icon,palette,Panel,PhotoShade,SegmentedControl,Sheet,T} from './ui';

const themes=[
  ['Classic','First visit','初次来华',require('../assets/sights/great-wall.jpg')],
  ['Nature','Nature','山水自然',require('../assets/cities/guilin.jpg')],
  ['Food & City','Food & city','美食与都市',require('../assets/cities/chongqing.jpg')],
  ['Culture','Culture','历史人文',require('../assets/cities/suzhou.jpg')],
] as const;

function Recommendation({item,people,onOpen}:{item:RouteMatch;people:number;onOpen:()=>void}){
  const zh=useLanguage()==='zh',t=useTranslate();
  const {choice,moves,days,total,currency,preliminary}=item;
  const p=choice.kind==='region'?choice.plan:undefined;
  const template=choice.kind==='featured'?choice.template:undefined;
  const data=p&&regionalGuide(p.id).data;
  const name=template?t(template.name):p!.order.length===1?
    visitName(regionalGuide(p!.id).stops[p!.order[0]!]!,zh?'zh':'en'):zh?data!.titleZh:data!.title;
  const route=template?tripRoute(templatePreferences(template)).map(id=>t(cities[id].name)).join(' → '):
    routeBases(regionalDays(p!)).map(i=>baseName(data!.bases[i]!,zh?'zh':'en')).join(' → ');
  const daily=dailyText(useMoney(),currency,total,days,people,zh)??money(currency,dailyRange(total,days,people),zh);
  const unpriced=choice.kind==='featured'?choice.unpriced.map(name=>t(name)).join(zh?'、':', '):'';
  const caption=zh?days+' 天 · '+(moves?'换 '+moves+' 次酒店':'不换酒店'):
    days+' days · '+(moves?moves+(moves===1?' hotel change':' hotel changes'):'One hotel base');
  return <Panel style={{padding:0,gap:0,overflow:'hidden'}}>
    <Pressable accessibilityRole="button" accessibilityLabel={(zh?'打开方案 · ':'See plan · ')+name}
      onPress={onOpen} style={({pressed})=>pressed&&{opacity:.78}}>
      <View style={{minHeight:148,padding:16,paddingTop:57,gap:4,justifyContent:'flex-end',backgroundColor:palette.night}}>
        {choice.kind==='featured'?<Image style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} source={routeCover(choice.template,choice.cover)}/>:
          <StopArt stop={choice.plan.id+choice.highlight}/>}
        <PhotoShade strong id={'finder-'+(template?.cover??p!.id)}/>
        <T raw kind="label" style={{color:palette.onPhoto}}>{caption}</T>
        <T raw kind="heading" style={{color:palette.onPhoto}}>{name}</T>
      </View>
      <View style={[common.row,{paddingHorizontal:16,paddingVertical:12}]}>
        <View style={{flex:1,gap:4}}>
          <T raw kind="card">{route}</T>
          <T raw kind="label">{money(currency,total,zh)}{preliminary?(zh?' · 部分小计':' · subtotal'):(zh?' · 预估合计':' · est. total')}</T>
          <Converted currency={currency} total={total}/>
          {unpriced?<T raw kind="small" style={{color:palette.warning}}>{zh?'未含 '+unpriced:'Not priced · '+unpriced}</T>:
            <T raw kind="small">{zh?daily+' / 人 / 天':daily+' per person/day'}</T>}
        </View>
        <Icon name="chevron"/>
      </View>
    </Pressable>
  </Panel>;
}

type Props={catalog:Place[];initial?:FinderInput;onClose:()=>void;
  onPick:(item:RouteMatch,options:FinderInput)=>void};
export function RouteFinderSheet({catalog,initial,onClose,onPick}:Props){
  const zh=useLanguage()==='zh',t=useTranslate(),{width,fontScale}=useWindowDimensions();
  const small=width/fontScale<355;
  const [input,change]=useState<FinderInput>(()=>initial??{start:defaultPreferences().start,days:7,people:1,budget:'Comfort',theme:'Classic',oneHotel:false});
  const [results,show]=useState(!!initial),[more,options]=useState(!!initial?.limit||initial?.budget==='Value'||initial?.budget==='Premium');
  const rates=useMoney();
  const unit=rates.currency??'CNY';
  const [ceilings,changeCeilings]=useState<Partial<Record<MoneyCode,string>>>(()=>({
    [input.limitCurrency??'CNY']:input.limit?.toString()??''
  }));
  const cap=ceilings[unit]??'';
  const set=(v:string)=>changeCeilings(old=>({...old,[unit]:v.normalize('NFKC').trim()}));
  const capCode=input.limitCurrency??'CNY';
  const hasQuote=quote(rates,unit,'CNY');
  const oldRate=rates.stale||rateAge(rates.table)>7;
  const modify=(patch:Partial<FinderInput>)=>change(p=>({...p,...patch}));
  const invalid=cap!==''&&(!/^[0-9]{1,11}$/.test(cap)||Number(cap)<=0);
  const matches=useMemo(()=>results?findRoutes(input,catalog,rates):[],[input,results,catalog,rates]);
  const references=new Set(matches.map(m=>quote(rates,m.currency,capCode)?.source));
  const theme=themes.find(v=>v[0]===input.theme)!;
  const title=zh?'帮我选路线':'Help me choose';
  const group=groupLabel(input.people,zh);
  return <Sheet key={results?'results':'criteria'} title={results?(zh?'推荐路线':'Your shortlist'):title} onClose={onClose} footer={!results&&<>
        <Button style={{alignSelf:'stretch',minHeight:50}} disabled={invalid} icon="message" onPress={()=>{
          modify({limit:cap?Number(cap):undefined,limitCurrency:cap?unit:undefined});show(true);
        }}>{zh?'查看推荐路线':'Find my route'}</Button>
  </>}>
    {results?<><View style={[common.row,{gap:8}]}>
      <View style={{flex:1,gap:4}}>
        <T raw kind="card">{theme[zh?2:1]} · {zh?'最多 '+input.days+' 天':'Up to '+input.days+' days'}</T>
        <T raw kind="small">{input.start} · {group} · {t(input.budget)}</T>
        {(input.limit||input.oneHotel)&&<T raw kind="small">{[input.limit?'≤ '+amountText(capCode,numberText(input.limit,zh)):'',input.oneHotel?(zh?'不换酒店':'One hotel base'):''].filter(Boolean).join(' · ')}</T>}
      </View>
      <Button mode="soft" icon="filters" onPress={()=>show(false)}>{zh?'更改':'Edit'}</Button>
    </View>
    {!!input.limit&&<T raw kind="small" style={oldRate?{color:palette.warning}:undefined}>
      {zh?'按全组估价上限筛选，已略过缺价或无汇率的路线。':'The group maximum uses the high estimate. Missing prices or rates are excluded.'}
      {references.has('manual')&&(zh?' · 自定汇率':' · Custom rate')}
      {references.has('ecb')&&' · ECB '+displayDate(rates.table.date,zh?'zh':'en')}
    </T>}
    {matches.length===0?<Panel>
      <T raw kind="heading">{zh?'没有完全符合的路线':'No exact match'}</T>
      <T raw>{zh?'试试多留一天、换酒店或调整预算。':'Try an extra day, a hotel change or a different budget.'}</T>
      <Button onPress={()=>show(false)}>{zh?'调整条件':'Adjust preferences'}</Button>
    </Panel>:<>
      <T raw kind="small">{zh?'全组当地费用预估，不含抵达和离开路线的大交通。':'Estimates cover your group on the route. Travel to and from it is extra.'}</T>
      {matches.map(m=><Recommendation key={m.choice.kind==='region'?m.choice.plan.id:m.choice.template.cover}
        item={m} people={input.people} onOpen={()=>onPick(m,input)}/>)}
      <T raw kind="small">{zh?'预订前请核对开放时间、余票与价格。':'Check opening hours, availability and prices before booking.'}</T>
    </>}</>:<>
      <View style={{gap:12}}>
        <T raw kind="card">{zh?'这次想体验什么？':'What draws you to China?'}</T>
        <View style={[common.wrap,{alignItems:'stretch',gap:12}]}>
          {themes.map(([key,en,cn,image])=>{
            const checked=input.theme===key;
            return <Pressable key={key} accessibilityRole="button" aria-pressed={checked} accessibilityState={{selected:checked}}
              accessibilityLabel={zh?cn:en} onPress={()=>modify({theme:key})}
              style={({pressed})=>[{flexBasis:'45%',minWidth:100,flexGrow:1,borderRadius:22,overflow:'hidden',
                minHeight:small?89:107,backgroundColor:palette.night,padding:12,justifyContent:'space-between',gap:16},pressed&&{opacity:.8}]}>
              <Image source={image} accessible={false} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
              <PhotoShade strong id={'find-theme-'+key.slice(0,2)}/>
              <View style={{alignSelf:'flex-end',width:23,height:23,borderRadius:16,alignItems:'center',justifyContent:'center',
                borderColor:palette.onPhoto,borderWidth:1.5,backgroundColor:checked?palette.accentFill:palette.photoGlass}}>
                {checked&&<Icon name="check" size={16} color={palette.onPhoto}/>}
              </View>
              <T raw kind="card" style={{fontSize:small?15:17,color:palette.onPhoto}}>{zh?cn:en}</T>
            </Pressable>;
          })}
        </View>
      </View>
      <Panel style={{gap:8}}>
        <T raw kind="small">{zh?'路线预览设置':'Route preview settings'}</T>
        <TravelDates start={input.start} onChange={start=>modify({start,dated:true})}/>
        <View style={common.rule}/>
        <Stepper label={zh?'可用天数':'Days available'} value={input.days} min={2} max={30} onChange={days=>modify({days})}/>
        <Stepper value={input.people} onChange={people=>modify({people})}/>
        <Pressable accessibilityRole="checkbox" accessibilityState={{checked:input.oneHotel}} aria-checked={input.oneHotel}
          onPress={()=>modify({oneHotel:!input.oneHotel})} style={[common.row,{minHeight:44}]}>
          <Icon name="bed" size={21}/><T raw style={{flex:1,color:palette.ink}}>{zh?'全程不换酒店':'Stay in one hotel'}</T>
          <View style={{width:40,height:24,padding:3,backgroundColor:input.oneHotel?palette.accentFill:palette.control,borderRadius:16,alignItems:input.oneHotel?'flex-end':'flex-start'}}>
            <View style={{backgroundColor:palette.paper,height:18,width:18,borderRadius:10}}/>
          </View>
        </Pressable>
        <View style={common.rule}/>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:more}} aria-expanded={more}
          onPress={()=>options(!more)} style={[common.row,{minHeight:44}]}>
          <Icon name="wallet"/><T raw style={{flex:1,color:palette.ink}}>{zh?'预算':'Budget'}</T>
          <T raw kind="label">{cap&&!invalid?'≤ '+amountText(unit,numberText(Number(cap),zh)):t(input.budget)}</T>
          <Icon name={more?'up':'down'} size={15}/>
        </Pressable>
        {more&&<>
          <SegmentedControl value={input.budget} options={budgets} onChange={budget=>modify({budget})}/>
          <MoneyDisplay compact/>
          <TextInput style={[common.input,{fontSize:16,minHeight:48}]} keyboardType="number-pad" maxLength={12} value={cap} onChangeText={set}
            placeholderTextColor={palette.muted} placeholder={zh?'全组预算上限（'+currencySign(unit)+'，选填）':'Group maximum in '+currencySign(unit)+' (optional)'}
            accessibilityLabel={zh?'全组'+currencySign(unit)+'上限':'Group maximum in '+currencySign(unit)}/>
          <T raw kind="small" style={invalid&&{color:palette.warning}}>{invalid?(zh?'请输入 1 至 11 位正整数。':'Use a positive whole number of up to 11 digits.'):
            (zh?'按全组费用高值筛选，不含往返大交通。缺价或无汇率的路线会略过。':'Uses the high group estimate and excludes travel to and from the route. Skips missing prices or rates.')}</T>
          {!hasQuote&&<T raw kind="small" style={{color:palette.warning}}>{zh?'需要手填人民币汇率，才能筛选内地路线。':'Set a yuan rate to include mainland routes.'}</T>}
        </>}
      </Panel>

    </>}
  </Sheet>;
}
