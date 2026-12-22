import { useEffect, useRef, useState, type ComponentRef } from 'react';
import type {ViewStyle} from 'react-native';
import {useReducedMotion} from './useReducedMotion';
import { Animated, Easing, Platform, Image, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useTranslate, useLanguage, toChinese } from './language';
import {regionalFeature} from './tripHub';
import {images} from './regionMedia';
import {tripRange} from './dates';
import {useChinaDate} from './useChinaDate';
import type {RegionalPreferences} from './regionPlan';
import { AtlasMap } from './AtlasMap';
import { cities, type CityId, cityIds, type Place } from './catalog';
import { normalize, searchAtlas, suggestedTools, corrections, type Shortcut } from './discovery';
import type { Favorites } from './favorites';
import { SightArt } from './SightArt';
import { GroupedList, ListRow } from './ui';
import { cityPhotos } from './cityPhotos';
import { formatDate, templatePreferences, templates, tripRoute, type RouteTemplate, type Trip } from './planner';
import { tripMoment } from './journey';
import { regions } from './regions';
import {regionIdeas,regionHit} from './regional';
import { routeCover } from './RoutesPage';
import { Button, common, depth, Icon, IconButton, PhotoShade, palette, Panel, radius, Sheet, T, type IconName } from './ui';


const swipeStyle:ViewStyle&{touchAction?:'pan-y'}=Platform.OS==='web'?{touchAction:'pan-y'}:{};
const preparation: { label: string; detail: string; color: string; icon: IconName }[] = [
  { label: 'Entry requirements', detail:'Passports and visas', color:'#407EEE', icon:'globe' },
  { label:'Payments & SIM',detail:'Cards, cash, SIMs and roaming',color:'#18A476',icon:'wallet' },
];

function RoundControl({icon,label,onPress,selected,small=false,disabled}: {
  icon:IconName;label:string;onPress:()=>void;selected?:boolean;small?:boolean;disabled?:boolean;
}) {
  const t = useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} aria-pressed={selected} onPress={onPress} disabled={disabled}
    style={({pressed})=>[styles.round,(pressed||disabled) && {opacity:.56}]}>
    <View style={[styles.bubble,small && {width:32,height:32}]}>
      <Icon name={icon} filled={selected} size={small?17:20} color={selected?'#DA364E':palette.ink}/>
    </View>
  </Pressable>;
}
const highlights: CityId[] = ['beijing','shanghai','zhangjiajie','chengdu','guilin','xian','lijiang','chongqing'];
const showcase = [...new Set([...highlights, ...cityIds])];

export function Explore({ memory,compact, onCity, onRegion, onSearch, onTemplate, onGuide, onRoutes, onVisa, onPayments,
  trip, savedRegion, onStop, onResume, favorites, onFavorite, onSaved, onPlan }: {
  memory:{selection:number;card:number};onResume: () => void; favorites: Favorites; onFavorite: (id:string)=>void; onSaved:()=>void; onPlan:()=>void;
  compact: boolean; onCity: (name: string) => void; onRegion: (id: string) => void; trip?: Trip; savedRegion?:RegionalPreferences;onStop:(index:number)=>void;
  onSearch: () => void; onTemplate: (template: RouteTemplate) => void; onGuide:(template:RouteTemplate)=>void; onRoutes: (index?:number) => void;
  onVisa: () => void; onPayments: () => void;
}) {
  const t = useTranslate();
  const lang = useLanguage();
  const zh = lang === 'zh';
  const actions = [onVisa, onPayments];
  const [lastCard, setLastCard] = useState(memory.card);
  const [atEnd, setEnd] = useState(false);
  const [selected,select]=useState(memory.selection);
  const reduce=useReducedMotion();
  const progress=useRef(new Animated.Value(1)).current;
  const touch=useRef<{x:number;y:number}|null>(null);
  const blockTap=useRef(0);
  const direction=useRef(1);
  useEffect(()=>{
    if(reduce){progress.setValue(1);return;}
    const animation=Animated.timing(progress,{toValue:1,duration:310,easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=='web'});
    animation.start();
    return ()=>animation.stop();
  },[selected,reduce,progress]);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width, height, fontScale } = useWindowDimensions();
  const mobile = compact || fontScale > 1.25;
  const tiny = width < 365;
  const inset = tiny ? 12 : mobile ? 18 : 34;
  const cardWidth = Math.round(Math.min(390, Math.max(335, width * .276)));
  const cityWidth = mobile ? Math.min(206,Math.round(width*.435)) : Math.round(Math.min(241, Math.max(180, (width-inset*2-80)/5.35)));
  const stride = cityWidth + (mobile?12:16);
  const count = Math.max(1,Math.floor((width-inset*2)/stride));
  const day=useChinaDate();
  const today = trip && tripMoment(trip,day);
  const regional=savedRegion&&regionalFeature(savedRegion,lang,day);
  const withTrip = !!(trip && today?.phase!=='past'||regional&&regional.end>=day);
  const selection=Math.min(selected,templates.length-(withTrip?0:1));
  useEffect(()=>{
    if(!memory.card)return;
    const id=requestAnimationFrame(()=>strip.current?.scrollTo({x:memory.card*stride,animated:false}));
    return ()=>cancelAnimationFrame(id);
  },[stride]);
  const showingTrip = !!withTrip && selection === 0;
  const chosen = showingTrip ? trip : undefined;
  const places=showingTrip?regional:undefined;
  const index = Math.max(0, selection - (withTrip ? 1 : 0));
  const template = templates[index]!;
  const preview = tripRoute(templatePreferences(template));
  const route = chosen ? tripRoute(chosen.preferences) : preview;
  const traveling = !!chosen && today?.phase === 'travel';
  const photoCity = traveling ? chosen.days[today.index]!.city : route[0]!;
  const live=traveling||!!places&&places.active>=0;
  const primary = live ? 'Open today' : showingTrip ? 'View itinerary' : 'Plan this route';
  const options = templates.length + (withTrip?1:0);
  const change = (step:number)=>{
    direction.current=step;
    if(!reduce)progress.setValue(0);
    memory.selection=(selection+step+options)%options;
    select(memory.selection);
  };
  const days = places?.days??chosen?.days.length??template.days;
  const heading = places?places.title:chosen ? (traveling ? t(cities[photoCity].name) : t('My trip')) :
    index === 0 ? t('Classic China') : t(template.name);
  const shortMap=showingTrip&&mobile&&height<760;
  const frame = mobile ? Math.min(524, Math.max(shortMap?265:tiny?303:345, height*(shortMap?.401:.496))) :
    Math.max(514,Math.min(Math.round(height*.61),Math.round(width*.47),684));
  const feature = <View style={[styles.feature, mobile
    ? {marginHorizontal:tiny?10:16,marginTop:-6,alignSelf:'center',maxWidth:660,width:width-(tiny?20:32)}
    : {position:'absolute',width:cardWidth,right:30,top:'50%',transform:[{translateY:'-50%'}]}]}>
    <View onTouchStart={e=>{
        const point=e.nativeEvent.touches[0];
        touch.current=point&&e.nativeEvent.touches.length===1?{x:point.pageX,y:point.pageY}:null;
      }} onTouchMove={e=>{
        const start=touch.current,point=e.nativeEvent.touches[0];
        if(!start||!point||e.nativeEvent.touches.length!==1){touch.current=null;return;}
        const dx=point.pageX-start.x,dy=point.pageY-start.y;
        if(Math.abs(dy)>27&&Math.abs(dy)>Math.abs(dx)){touch.current=null;return;}
        if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.6){
          touch.current=null;
          blockTap.current=Date.now()+350;
          change(dx<0?1:-1);
        }
      }} onTouchEnd={()=>{touch.current=null}} onTouchCancel={()=>{touch.current=null}}
      style={[styles.photoTop,{minHeight:mobile ? Math.min(201,Math.max(tiny?130:153,Math.round(height*.19))) : Math.round(frame*.46)},
        swipeStyle]}>
      <Animated.Image source={places?images[places.id+places.photoIndex]!.source:chosen ? cityPhotos[photoCity] : routeCover(template)} resizeMode="cover"
        style={[styles.fill,{opacity:progress.interpolate({inputRange:[0,1],outputRange:[.6,1]}),
          transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[direction.current*12,0]})},
            {scale:progress.interpolate({inputRange:[0,1],outputRange:[1.10,1]})}]}]} key={selection}/>
      <PhotoShade id="route-light" strong />
      <Pressable style={({pressed})=>[StyleSheet.absoluteFill,pressed&&{backgroundColor:'rgba(2,19,46,.18)'}]}
        accessibilityRole="button" accessibilityLabel={showingTrip?t(primary):(zh?'浏览攻略 · ':'View guide · ')+heading}
        onPress={()=>{if(Date.now()>=blockTap.current){if(showingTrip)onResume();else onGuide(template);}}}/>
      <View pointerEvents="box-none" style={styles.overlayControls}>
        <View pointerEvents="none" style={styles.duration}><Icon name="calendar" color={palette.ink} size={15}/>
          <T kind="label" style={{color:palette.ink}}>{days} {days===1?'day':'days'}</T>
        </View>
        <View style={{flexDirection:'row'}}>
          <RoundControl label="Previous route" icon="back" onPress={()=>{if(Date.now()>=blockTap.current)change(-1)}}/>
          <RoundControl label="Next route" icon="chevron" onPress={()=>{if(Date.now()>=blockTap.current)change(1)}}/>
        </View>
      </View>
      <View pointerEvents="none" style={[common.row,{paddingHorizontal:mobile?17:22,paddingTop:14,paddingBottom:mobile?16:21}]}>
        <View style={{flex:1,gap:3}}>
          {(!mobile || showingTrip) && <T kind="label" style={styles.eyebrow}>{showingTrip ? live ? 'Today' : 'Coming up' : 'Featured route'}</T>}
          <T raw kind="heading" style={[styles.white,{fontSize:mobile?(tiny?24:28):31,lineHeight:mobile?(tiny?28:33):36,letterSpacing:-.8}]}>{heading}</T>
        </View>
        <View style={{borderWidth:1,borderColor:'rgba(255,255,255,.48)',backgroundColor:'rgba(6,22,47,.35)',
          width:33,height:33,alignItems:'center',justifyContent:'center',borderRadius:18}}>
          <Icon name="right" color="#FFF" size={18}/>
        </View>
      </View>
    </View>
    <View style={{gap:mobile?10:14,paddingTop:mobile?12:19,paddingBottom:mobile?14:17,paddingHorizontal:mobile?(tiny?11:15):22}}>
      {places?<View style={{gap:3}}>
        {places.bases.join(' → ')!==heading&&<T raw numberOfLines={shortMap?1:2} kind="card" style={{fontSize:mobile?16:18}}>{places.bases.join(' → ')}</T>}
        <T raw kind="small">{tripRange(places.start,places.end,lang)}</T>
      </View>:<View style={[common.wrap,{gap:mobile?5:7}]}>
        {route.map((city,i)=><View key={city+i} style={{flexDirection:'row',alignItems:'center',gap:mobile?5:7}}>
          {i>0 && <Icon name="right" size={mobile?14:16} color={palette.muted}/>}
          <Pressable hitSlop={5} accessibilityRole="button" onPress={()=>onCity(city)} style={({pressed})=>pressed&&{opacity:.6}}>
            <T kind="card" style={{fontSize:mobile?15:17,lineHeight:23}}>{cities[city].name}</T>
          </Pressable>
        </View>)}
      </View>}
      {!places&&(!mobile||!!chosen) && <T numberOfLines={3} style={{fontSize:15,lineHeight:22}}>
        {chosen ? formatDate(chosen.preferences.start,false,lang)+' – '+formatDate(chosen.days.at(-1)!.date,false,lang) : template.description}
      </T>}
      <View style={{flexDirection:mobile?'row':'column',gap:mobile?7:2}}>
        <Button style={[{alignSelf:'stretch',paddingHorizontal:5}, mobile&&{flex:1}]}
          onPress={showingTrip?onResume:()=>onTemplate(template)}>{primary}</Button>
        <Button mode={mobile?'soft':'plain'} style={[{alignSelf:'stretch',paddingHorizontal:4},mobile&&{flex:1}]}
          onPress={()=>onRoutes(showingTrip?undefined:index)}>Compare routes</Button>
      </View>
    </View>
  </View>;
  return <View style={{gap:mobile?19:24}}>
    <View>
      <AtlasMap compact={mobile} onCity={onCity} onRegion={onRegion} trip={chosen} preview={preview} stops={places?.stops}
        onStop={rank=>{const stop=places?.stops[rank-1];if(stop)onStop(stop.index)}}
        onSearch={onSearch} height={frame} insetRight={mobile?0:cardWidth+38}/>
      {feature}
    </View>
    <View style={{gap:mobile?8:14,maxWidth:1512,width:'100%',alignSelf:'center'}}>
      <View style={[common.row,{paddingHorizontal:inset,justifyContent:'space-between',flexWrap:'wrap'}]}>
        <T kind="heading" style={{fontSize:mobile?21:27,letterSpacing:-.65,lineHeight:32}}>Explore cities</T>
        <View style={common.row}>
          <Button mode="plain" icon="heart" onPress={onSaved}>Favorites</Button>
          {!mobile && <View style={{flexDirection:'row'}}>
            <RoundControl icon="back" label="Previous cities" disabled={lastCard===0} onPress={()=>strip.current?.scrollTo({x:Math.max(0,lastCard-count)*stride,animated:true})}/>
            <RoundControl icon="chevron" label="More cities" disabled={atEnd} onPress={()=>strip.current?.scrollTo({x:(lastCard+count)*stride,animated:true})}/>
          </View>}
        </View>
      </View>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} snapToInterval={stride} decelerationRate="fast"
        contentContainerStyle={{paddingHorizontal:inset, gap:mobile?12:16}} scrollEventThrottle={100}
        onScroll={({nativeEvent:e})=>{
          memory.card=Math.max(0,Math.round(e.contentOffset.x/stride));
          setLastCard(memory.card);
          setEnd(e.contentOffset.x + e.layoutMeasurement.width > e.contentSize.width-4);
        }}>
        {showcase.map((id,i)=>{
          const city = cities[id];
          const marked = favorites.cities.includes(id);
          return <View key={id} style={[styles.tile,{width:cityWidth,height:Math.round(cityWidth*(mobile?1.07:.92))}]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t(city.name)} onPress={()=>onCity(id)}
              style={({pressed})=>[StyleSheet.absoluteFill,{justifyContent:'flex-end',padding:15},pressed&&{opacity:.8}]}>
              {i<=lastCard+count+1 && <Image source={cityPhotos[id]} style={styles.fill} resizeMode="cover"/>}
              <PhotoShade id={'light-'+id}/>
              <T kind="heading" numberOfLines={1} style={[styles.white,{fontSize:mobile?19:23}]}>{city.name}</T>
              <T raw kind="small" style={[styles.white,{opacity:.94,marginTop:2}]}>{zh?city.name:city.chinese}</T>
            </Pressable>
            <View style={{position:'absolute',top:5,right:5}}>
              <RoundControl small icon="heart" label={(zh?(marked?'取消收藏':'收藏'):(marked?'Unsave ':'Save '))+t(city.name)}
                onPress={()=>onFavorite(id)} selected={marked}/>
            </View>
          </View>;
        })}
      </ScrollView>
    </View>
    <View style={{paddingHorizontal:inset,gap:13,width:'100%',maxWidth:1512,alignSelf:'center'}}>
      <View style={[common.wrap,{justifyContent:'space-between'}]}>
        <T kind="heading">Before you go</T>
        <Button mode="plain" icon="plus" onPress={onPlan}>Build a trip</Button>
      </View>
      <View style={{flexDirection:mobile?'column':'row',gap:mobile?10:16}}>
        {preparation.map(({label,detail,icon,color},index)=><Pressable key={label} accessibilityRole="button"
          onPress={actions[index]} style={({pressed})=>[styles.preparation,!mobile && {flex:1},pressed && {opacity:.75}]}>
          <View style={[common.iconTile,{backgroundColor:color}]}><Icon name={icon} size={20} color="#FFF"/></View>
          <View style={{flex:1}}><T kind="card">{label}</T><T kind="small">{detail}</T></View>
          <Icon name="chevron" color={palette.muted} size={17}/>
        </Pressable>)}
      </View>
    </View>
  </View>;
}

export function Destinations({ initial,onQuery,onShortcut, onAsk, onFocus, onRegion, onCity, onClose, catalog, favorites, onPlace, onShow }: {
  initial:string; onQuery:(value:string)=>void;
  onShortcut:(topic:Shortcut)=>void; onAsk:(value:string)=>void; onFocus:(id:string,index:number)=>void;
  catalog: Place[]; favorites: Favorites; onPlace: (place: Place) => void;
  onShow: (english: string, chinese: string, pinyin: string) => void;
  onRegion: (id: string) => void; onCity: (name: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState(initial);
  const [directory,setDirectory]=useState(false);
  const t = useTranslate();
  const language = useLanguage();
  const [limit,more]=useState(8);
  const change=(value:string)=>{setQuery(value);onQuery(value);more(8)};
  const results=searchAtlas(query,catalog),{city}=results;
  const tools=suggestedTools(query);
  const places=results.places.slice(0,limit),food=results.food.slice(0,limit),phrases=results.phrases.slice(0,limit);
  const match = normalize(query);
  const found = regions.flatMap(region => {
    const regionMatch = [region.name, region.chinese,region.signatureFood].some(name => normalize(name).includes(match)) || !!regionHit(region,match);
    const results = regionMatch ? region.cities : region.cities.filter(name => [name, toChinese(name)].some(value => normalize(value).includes(match)));
    return results.length ? [{ region, results }] : [];
  });
  const empty=!!match&&!city&&!found.length&&!places.length&&!food.length&&!phrases.length&&!tools.length;
  const guesses=empty?corrections(query,catalog,regions.flatMap(r=>[r.name,...r.cities])):[];
  const total=Math.max(places.length&&results.places.length,food.length&&results.food.length,phrases.length&&results.phrases.length,match&&!city?found.length:0);
  return <Sheet title="Search China" detail="Regions, cities, sights, dishes and phrases" onClose={onClose}>
    <View style={common.row}>
      <TextInput maxLength={120} autoCorrect={false} autoFocus={!initial} accessibilityLabel={t('Destination search')} value={query} onChangeText={change}
        placeholder={t('Try Xi’an, panda or taxi')} placeholderTextColor={palette.muted} style={[common.input,{flex:1,fontSize:16}]} />
      {!!query&&<IconButton round name="close" label="Clear search" onPress={()=>change('')}/>}
    </View>
    {!!tools.length&&<GroupedList>{tools.map(tool=><ListRow key={tool.topic} title={tool.label} subtitle="Toolkit" icon={tool.icon} onPress={()=>onShortcut(tool.topic)} />)}</GroupedList>}
    {!match && <SavedList {...{ favorites, catalog, onCity, onPlace }} />}
    {!!city && <GroupedList><ListRow title={city.name} subtitle="Open city guide" icon="map" onPress={() => onCity(city.id)} />
      {regions.filter(r=>r.cities.includes(city.name)).map(r=><ListRow key={r.id} title={(language==='zh'?'地区路线 · ':'Regional plan · ')+(language==='zh'?r.chinese:r.name)} icon="calendar" onPress={()=>onRegion(r.id)}/>)}</GroupedList>}
    {empty&&<>
      {guesses.length?<><T kind="card">Did you mean…</T><View style={common.wrap}>{guesses.map(name=><Button key={name} mode="soft" onPress={()=>change(name)}>{name}</Button>)}</View></>:<T>No matches. Try a shorter name or a Chinese character.</T>}
      <Button icon="spark" onPress={()=>onAsk(query.trim())}>Ask the trip assistant</Button>
      <T kind="small">Review your question before sending.</T>
    </>}
    {!match && <View style={common.wrap}>{['Forbidden City', 'Pandas', 'Great Wall', 'Taxi', 'Alipay', 'eSIM'].map(label =>
      <Button key={label} mode="soft" onPress={() => change(label)}>{label}</Button>)}</View>}
    {!!places.length && <><T kind="heading">Places</T><GroupedList>{places.map(place =>
      <ListRow key={place.id} title={place.name} subtitle={cities[place.city].name} leading={<SightArt place={place} />} onPress={() => onPlace(place)} />)}</GroupedList></>}
    {!!food.length && <><T kind="heading">Food</T><GroupedList>{food.map(({ city, dish }) =>
      <ListRow key={city + dish.chinese} title={dish.name} subtitle={cities[city].name} icon="food"
        onPress={() => onShow(dish.name, dish.chinese, dish.pinyin)} />)}</GroupedList></>}
    {!!phrases.length && <><T kind="heading">Travel phrases</T><GroupedList>{phrases.map(({ group, card }) =>
      <ListRow key={group + card[0]} title={card[language === 'zh' ? 1 : 0]} subtitle={group} onPress={() => onShow(...card)} />)}</GroupedList></>}
    {!match && <Button mode="outline" icon="map" onPress={()=>setDirectory(!directory)}>{language==='zh'?(directory?'收起地区目录':'浏览全部 34 个地区'):(directory?'Hide directory':'Browse all 34 regions')}</Button>}
    {!match && directory && <View style={common.wrap}>{regions.map(r=><Button key={r.id} mode="soft" onPress={()=>onRegion(r.id)}>{r.name}</Button>)}</View>}
    {!!match && !city && found.slice(0,limit).map(({ region, results }) => <Panel key={region.id}>
      <Pressable accessibilityRole="button" onPress={() => onRegion(region.id)} style={[common.row, { minHeight: 44, justifyContent: 'space-between' }]}>
        <T kind="card">{region.name} {language === 'en' && <T raw kind="small">{region.chinese}</T>}</T><Icon name="chevron" size={16} />
      </Pressable>
      {!!regionHit(region,match)&&<Button mode="soft" icon="pin" onPress={()=>onFocus(region.id,regionIdeas(region).choices.findIndex(v=>v.name===regionHit(region,match)?.name))}>{regionHit(region,match)!.name}</Button>}
      <View style={common.wrap}>{results.map(name => <Button key={name} mode="soft" onPress={() => onCity(name)}>{name}</Button>)}</View>
    </Panel>)}
    {total>limit&&<Button mode="soft" onPress={()=>more(limit+16)}>Show more results</Button>}
  </Sheet>;
}

export function SavedList({ favorites, catalog, onCity, onPlace }: {
  favorites: Favorites; catalog: Place[]; onCity: (name: string) => void; onPlace: (place: Place) => void;
}) {
  const saved = catalog.filter(place => favorites.places.includes(place.id));
  if (!favorites.cities.length && !saved.length) return null;
  return <View style={common.stack}>
    <T kind="heading">Favorites</T>
    <GroupedList>
      {favorites.cities.map(key => <ListRow key={key} icon="heart" title={Object.values(cities).find(city => city.id === key)?.name ?? key} onPress={() => onCity(key)} />)}
      {saved.map(place => <ListRow key={place.id} leading={<SightArt place={place} />} title={place.name} subtitle={cities[place.city].name} onPress={() => onPlace(place)} />)}
    </GroupedList>
  </View>;
}

const styles = StyleSheet.create({
  fill:{...StyleSheet.absoluteFill,width:'100%',height:'100%',backgroundColor:'#DCE6F2'},
  feature:{...depth.float,overflow:'hidden',backgroundColor:palette.paper,borderRadius:25},
  photoTop:{backgroundColor:palette.forest,justifyContent:'space-between',overflow:'hidden'},
  overlayControls:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:8,paddingLeft:15,paddingRight:9},
  duration:{...depth.glass,borderRadius:18,minHeight:34,paddingHorizontal:12,gap:6,alignItems:'center',flexDirection:'row'},
  round:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  bubble:{...depth.glass,...depth.card,width:36,height:36,borderRadius:21,alignItems:'center',justifyContent:'center'},
  white:{color:'#FFF',textShadowColor:'rgba(0,0,0,.2)',textShadowRadius:3,textShadowOffset:{width:0,height:1}},
  eyebrow:{color:'#FFF',fontWeight:'600',fontSize:13,letterSpacing:.4},
  tile:{borderRadius:radius.card,overflow:'hidden',backgroundColor:palette.forest},
  preparation:{...depth.card,backgroundColor:palette.paper,borderRadius:radius.group,padding:16,flexDirection:'row',gap:12,alignItems:'center'},
});
