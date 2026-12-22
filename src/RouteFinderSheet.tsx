import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,TextInput,useWindowDimensions,View} from 'react-native';
import {cities,type Place} from './catalog';
import {useLanguage,useTranslate} from './language';
import {budgets,defaultPreferences,templatePreferences,tripRoute} from './planner';
import {groupLabel,Stepper} from './CostSummary';
import {TravelDates} from './TravelDates';
import {money} from './regionBudget';
import {images} from './regionMedia';
import {baseName,regionalDays,regionalGuide,routeBases,visitName} from './regionPlan';
import {routeCover} from './RoutesPage';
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
  const image=choice.kind==='featured'?routeCover(choice.template,choice.cover):images[choice.plan.id+choice.highlight]!.source;
  const daily=money(currency,[Math.floor(total[0]/(people*days)),Math.ceil(total[1]/(people*days))]);
  const unpriced=choice.kind==='featured'?choice.unpriced.map(name=>t(name)).join(zh?'、':', '):'';
  const caption=zh?days+' 天 · '+(moves?'换 '+moves+' 次酒店':'不换酒店'):
    days+' days · '+(moves?moves+(moves===1?' hotel change':' hotel changes'):'One hotel base');
  return <Panel style={{padding:0,gap:0,overflow:'hidden'}}>
    <Pressable accessibilityRole="button" accessibilityLabel={(zh?'打开方案 · ':'See plan · ')+name}
      onPress={onOpen} style={({pressed})=>pressed&&{opacity:.78}}>
      <View style={{minHeight:148,padding:17,paddingTop:57,gap:4,justifyContent:'flex-end',backgroundColor:palette.forest}}>
        <Image style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} source={image}/>
        <PhotoShade strong id={'finder-'+(template?.cover??p!.id)}/>
        <T raw kind="label" style={{color:'#fff'}}>{caption}</T>
        <T raw kind="heading" style={{color:'#fff'}}>{name}</T>
      </View>
      <View style={[common.row,{paddingHorizontal:17,paddingVertical:13}]}>
        <View style={{flex:1,gap:4}}>
          <T raw kind="card">{route}</T>
          <T raw kind="label">{money(currency,total)}{preliminary?(zh?' · 部分小计':' · subtotal'):(zh?' · 预估合计':' · est. total')}</T>
          {unpriced?<T raw kind="small" style={{color:palette.warning}}>{zh?'未含 '+unpriced:'Not priced · '+unpriced}</T>:
            <T raw kind="small">{zh?'约 '+daily+' / 人 / 天':'About '+daily+' per person/day'}</T>}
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
  const [cap,set]=useState(input.limit?.toString()??'');
  const modify=(patch:Partial<FinderInput>)=>change(p=>({...p,...patch}));
  const invalid=cap!==''&&(!/^[0-9]{1,8}$/.test(cap)||Number(cap)<=0);
  const matches=useMemo(()=>results?findRoutes(input,catalog):[],[input,results,catalog]);
  const theme=themes.find(v=>v[0]===input.theme)!;
  const title=zh?'帮我选路线':'Help me choose';
  const group=groupLabel(input.people,zh);
  return <Sheet key={results?'results':'criteria'} title={results?(zh?'推荐路线':'Your shortlist'):title} onClose={onClose}>
    {results?<><View style={[common.row,{gap:6}]}>
      <View style={{flex:1,gap:4}}>
        <T raw kind="card">{theme[zh?2:1]} · {zh?'最多 '+input.days+' 天':'Up to '+input.days+' days'}</T>
        <T raw kind="small">{input.start} · {group} · {t(input.budget)}</T>
        {(input.limit||input.oneHotel)&&<T raw kind="small">{[input.limit?'≤ CNY '+input.limit:'',input.oneHotel?(zh?'不换酒店':'One hotel base'):''].filter(Boolean).join(' · ')}</T>}
      </View>
      <Button mode="soft" icon="filters" onPress={()=>show(false)}>{zh?'更改':'Edit'}</Button>
    </View>
    {matches.length===0?<Panel>
      <T raw kind="heading">{zh?'没有完全符合的路线':'No exact match'}</T>
      <T raw>{zh?'可以多留一天、允许换酒店，或调整预算。也可以直接问助手定制。':'Try one more day, allow a hotel change or adjust your budget. The assistant can also build a custom trip.'}</T>
      <Button onPress={()=>show(false)}>{zh?'调整条件':'Adjust preferences'}</Button>
    </Panel>:<>
      <T raw kind="small">{zh?'全组当地费用预估，不含抵达和离开路线的大交通。':'Estimates cover your group on the route. Travel to and from it is extra.'}</T>
      {matches.map(m=><Recommendation key={m.choice.kind==='region'?m.choice.plan.id:m.choice.template.cover}
        item={m} people={input.people} onOpen={()=>onPick(m,input)}/>)}
      <T raw kind="small">{zh?'预订前请核对开放时间、余票与价格。':'Check opening hours, availability and prices before booking.'}</T>
    </>}</>:<>
      <View style={{gap:10}}>
        <T raw kind="card">{zh?'这次想体验什么？':'What draws you to China?'}</T>
        <View style={[common.wrap,{alignItems:'stretch',gap:10}]}>
          {themes.map(([key,en,cn,image])=>{
            const checked=input.theme===key;
            return <Pressable key={key} accessibilityRole="button" aria-pressed={checked} accessibilityState={{selected:checked}}
              accessibilityLabel={zh?cn:en} onPress={()=>modify({theme:key})}
              style={({pressed})=>[{flexBasis:'45%',minWidth:100,flexGrow:1,borderRadius:19,overflow:'hidden',
                minHeight:small?89:107,backgroundColor:palette.forest,padding:11,justifyContent:'space-between',gap:17},pressed&&{opacity:.8}]}>
              <Image source={image} accessible={false} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
              <PhotoShade strong id={'find-theme-'+key.slice(0,2)}/>
              <View style={{alignSelf:'flex-end',width:23,height:23,borderRadius:13,alignItems:'center',justifyContent:'center',
                borderColor:'white',borderWidth:1.5,backgroundColor:checked?palette.green:'rgba(10,21,43,.24)'}}>
                {checked&&<Icon name="check" size={16} color="white"/>}
              </View>
              <T raw kind="card" style={{fontSize:small?15:17,color:'#FFF'}}>{zh?cn:en}</T>
            </Pressable>;
          })}
        </View>
      </View>
      <Panel style={{gap:8}}>
        <TravelDates start={input.start} onChange={start=>modify({start})}/>
        <View style={common.rule}/>
        <Stepper label={zh?'可用天数':'Days available'} value={input.days} min={2} max={30} onChange={days=>modify({days})}/>
        <Stepper value={input.people} onChange={people=>modify({people})}/>
        <Pressable accessibilityRole="checkbox" accessibilityState={{checked:input.oneHotel}} aria-checked={input.oneHotel}
          onPress={()=>modify({oneHotel:!input.oneHotel})} style={[common.row,{minHeight:44}]}>
          <Icon name="bed" size={21}/><T raw style={{flex:1,color:palette.ink}}>{zh?'全程不换酒店':'Stay in one hotel'}</T>
          <View style={{width:40,height:24,padding:3,backgroundColor:input.oneHotel?palette.green:'#D4DBE5',borderRadius:14,alignItems:input.oneHotel?'flex-end':'flex-start'}}>
            <View style={{backgroundColor:'#fff',height:18,width:18,borderRadius:12}}/>
          </View>
        </Pressable>
        <View style={common.rule}/>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:more}} aria-expanded={more}
          onPress={()=>options(!more)} style={[common.row,{minHeight:44}]}>
          <Icon name="wallet"/><T raw style={{flex:1,color:palette.ink}}>{zh?'预算':'Budget'}</T>
          <T raw kind="label">{cap&&!invalid?'≤ CNY '+cap:t(input.budget)}</T>
          <Icon name={more?'up':'down'} size={15}/>
        </Pressable>
        {more&&<>
          <SegmentedControl value={input.budget} options={budgets} onChange={budget=>modify({budget})}/>
          <TextInput style={common.input} keyboardType="number-pad" maxLength={12} value={cap} onChangeText={set}
            placeholderTextColor={palette.muted} placeholder={zh?'全组预算上限（人民币，选填）':'Group maximum in CNY (optional)'}
            accessibilityLabel={zh?'全组人民币上限':'Group maximum in CNY'}/>
          <T raw kind="small" style={invalid&&{color:palette.warning}}>{invalid?(zh?'请输入 1 至 8 位正整数。':'Use up to eight digits, greater than zero.'):
            (zh?'预算上限按全组预估高值筛选，仅限人民币路线，不包含往返大交通。':'A cap uses the high end of the group estimate for CNY routes. Excludes getting to and from the route.')}</T>
        </>}
      </Panel>
      <Button style={{alignSelf:'stretch',minHeight:50}} disabled={invalid} icon="spark" onPress={()=>{
        modify({limit:cap?Number(cap):undefined});show(true);
      }}>{zh?'查看推荐路线':'Find my route'}</Button>
    </>}
  </Sheet>;
}
