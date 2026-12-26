import {outingDaysNeeded} from './outingPlan';
import {sightTitle} from './sightTitle';
import {useState} from 'react';
import {Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View} from 'react-native';
import {cities, cityIds, type CityId, type Place} from './catalog';
import {CitySearchHint} from './CitySearchHint';
import {regionCaption} from './regions';
import {cityLookup} from './prefectures';
import {matchCities} from './cityGroups';
import {DiscoverPhoto} from './DiscoverPhoto';
import {coverSize} from './imageSource';
import {useLanguage, useTranslate} from './language';
import {chooseCities, questions, suggestions, themes, toggle, type Answers, type Quiz} from './planFlow';
import {maxCities} from './planner';
import {Button, common, Icon, palette, PhotoShade, radius, spacing, T} from './ui';

type Props = {answers: Answers; catalog: Place[]; place?: string; change: (a: Answers)=>void; help: ()=>void};

export function PlanCities({answers:a,catalog,place,change,help}: Props) {
  const [query,search] = useState('');
  const [theme,choose] = useState<number>();
  const [page,show] = useState(0);
  const {width} = useWindowDimensions();
  const zh=useLanguage()==='zh', t=useTranslate();
  const label=zh?'搜索城市':'Search cities';
  const name=(id:CityId)=>zh?cities[id].chinese:cities[id].name;
  const selected=a.cities;
  const add=(id:CityId)=>{
    const next=chooseCities(a,toggle(selected,id),catalog);
    change(next);
    if (query) {search('');show(0)}
  };
  const source=catalog.find(p=>p.id===place);
  const group=theme===undefined ? undefined : themes[theme];
  const {guess,provinces}=cityLookup(query);
  const results=query.trim() ? matchCities(query,cityIds) : group?.[2] ?? cityIds;
  const browsing=!!query.trim() || theme!==undefined;
  const cardWidth=width<620?'48%':'32%';
  return <View style={Platform.OS==='ios'&&width<620?s.compact:common.stack}>
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={palette.muted} style={common.input}
      autoCorrect={false} autoCapitalize="none" value={query} maxLength={60} onChangeText={value=>{search(value);show(0)}}/>
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <T raw kind="small">{zh?'最多选 6 座城市':'Choose up to 6 cities'}</T>
      <T raw kind="label">{selected.length} / {maxCities}</T>
    </View>
    {!!selected.length && <View style={common.wrap}>{selected.map(id=>
      <Pressable key={id} accessibilityRole="button" accessibilityLabel={(zh?'移除':'Remove ')+name(id)}
        onPress={()=>add(id)} style={[common.row,s.pill]}>
        <T raw kind="label">{name(id)}</T><Icon name="close" size={16}/>
      </Pressable>)}</View>}
    {source && !selected.includes(source.city) && <Button mode="soft" icon="plus" onPress={()=>{
      const next=chooseCities(a,[...selected,source.city],catalog);
      change({...next,...(source.outing?.stay&&next.days===undefined?{days:outingDaysNeeded(source,next)}:{}),pins:[...next.pins,source.id]});
    }} disabled={selected.length>=maxCities}>{name(source.city)+' · '+t(sightTitle(source.name))}</Button>}
    {source?.outing?.stay&&<T raw>{zh?'选择'+name(source.city)+'作为行程基地。另订当地住宿，确认往返班次。':
      'Choose '+name(source.city)+' as the planning base. Book a separate stay and check both connections.'}</T>}
    {browsing ? <>
      <View style={[common.row,{justifyContent:'space-between'}]}>
        <T raw kind="card" style={{flex:1}}>{query.trim()?zh?'搜索结果':'Results':group?.[zh?1:0] ?? (zh?'全部城市':'All cities')}</T>
        <Button mode="plain" onPress={()=>{choose(undefined);search('');show(0)}}>{zh?'浏览主题':'All themes'}</Button>
      </View>
      <CitySearchHint guess={guess} provinces={provinces} choose={r=>{search(regionCaption(r,false));show(0)}}/>
      <View style={s.grid}>{results.slice(page*8,page*8+8).map(id=>{
        const picked=selected.includes(id), disabled=!picked && selected.length>=maxCities;
        return <Pressable key={id} accessibilityRole="button" accessibilityLabel={name(id)} aria-pressed={picked}
          accessibilityState={{selected:picked,disabled}} disabled={disabled} onPress={()=>add(id)}
          style={({pressed})=>[s.card,{width:cardWidth},(disabled||pressed)&&s.dim]}>
          <DiscoverPhoto cover={{city:id}} style={s.photo}/>
          <PhotoShade id={'choose-'+id} strong/>
          {picked && <View style={s.check}><Icon name="check" size={18}/></View>}
          <T raw kind="card" style={s.caption}>{name(id)}</T>
        </Pressable>;
      })}</View>
      {!provinces&&!results.length && <T raw>{zh?'没找到城市，请换个写法。':'No cities found. Try another spelling.'}</T>}
      {results.length>8 && <View style={[common.row,{justifyContent:'center'}]}>
        <Button mode="plain" disabled={!page} onPress={()=>show(page-1)}>{zh?'上一页':'Previous'}</Button>
        <T raw kind="small">{page+1} / {Math.ceil(results.length/8)}</T>
        <Button mode="plain" disabled={(page+1)*8>=results.length} onPress={()=>show(page+1)}>{zh?'更多城市':'More cities'}</Button>
      </View>}
    </> : <>
      <View style={s.grid}>{themes.map(([en,cn],i)=>
        <Pressable key={en} accessibilityRole="button" accessibilityLabel={zh?cn:en} onPress={()=>choose(i)}
          style={({pressed})=>[s.card,{width:cardWidth},pressed&&s.dim]}>
          <DiscoverPhoto cover={{theme:en}} style={s.photo}/>
          <PhotoShade id={'theme-'+i} strong/>
          <T raw kind="card" style={s.caption}>{zh?cn:en}</T>
        </Pressable>)}</View>
      <View style={{alignItems:'center'}}>
        <Button mode="plain" onPress={()=>choose(themes.length)}>{zh?'全部城市':'All cities'}</Button>
      </View>
    </>}
    <Button style={{alignSelf:'stretch'}} mode="soft" icon="help" onPress={help}>
      {zh?'还没想好，帮我选':'Not sure, help me choose'}
    </Button>
  </View>;
}

export function CityQuiz({quiz,change,pick}: {quiz: Quiz; change:(q:Quiz)=>void; pick:(ids:CityId[])=>void}) {
  const zh=useLanguage()==='zh';
  const {question,choices}=quiz;
  const row=questions[question as 0|1|2];
  if (!row) return <View style={common.stack}>
    <T raw kind="small">{zh?'先选一条路线，之后还可增减城市。':'Choose a route. You can change the cities later.'}</T>
    {suggestions(choices).map(ids=>{
      const label=ids.map(id=>zh?cities[id].chinese:cities[id].name).join(' → ');
      return <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={()=>pick(ids)}
        style={({pressed})=>[s.card,{minHeight:158},pressed&&s.dim]}>
        <DiscoverPhoto cover={{city:ids[0]!}} style={s.photo}/>
        <PhotoShade id={'suggest-'+ids[0]} strong/>
        <T raw kind="card" style={s.caption}>{label}</T>
      </Pressable>;
    })}
  </View>;
  return <View style={common.stack}>
    {row.slice(1).map((pair,index)=>{
      const selected=choices[question]===index;
      return <Pressable key={pair[0]} accessibilityRole="button" accessibilityLabel={pair[zh?1:0]}
        aria-pressed={selected} accessibilityState={{selected}} onPress={()=>{
          const next=[...choices];next[question]=index;change({question,choices:next});
        }} style={[common.row,s.option,selected&&s.selected]}>
        <T raw kind="card" style={{flex:1}}>{pair[zh?1:0]}</T>
        {selected&&<Icon name="done"/>}
      </Pressable>;
    })}
    <Button style={{alignSelf:'stretch'}} disabled={choices[question]===undefined}
      onPress={()=>change({question:(question+1) as Quiz['question'],choices})}>
      {question===2 ? zh?'查看建议':'See suggestions' : zh?'下一步':'Next'}
    </Button>
  </View>;
}

const s=StyleSheet.create({
  compact:{gap:spacing.xs},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
  card:{minHeight:104,backgroundColor:palette.photoLoading,padding:12,justifyContent:'flex-end',borderRadius:radius.image,overflow:'hidden'},
  photo:{...StyleSheet.absoluteFill,...coverSize},
  caption:{color:palette.onPhoto},
  check:{position:'absolute',top:8,right:8,padding:4,borderRadius:radius.round,backgroundColor:palette.paper},
  dim:{opacity:.55},
  pill:{borderRadius:radius.round,minHeight:44,paddingHorizontal:14,gap:6,backgroundColor:palette.tint},
  option:{minHeight:68,padding:16,borderWidth:1,borderRadius:radius.image,borderColor:palette.line,backgroundColor:palette.paper},
  selected:{borderColor:palette.accent,backgroundColor:palette.tint},
});
