import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,View} from 'react-native';
import {MapDetail,detailAt} from './MapDetail';
import {rulerFor} from './mapMeasure';
import {RouteScale} from './RouteScale';
import {MapWater} from './MapWater';
import Svg,{Circle,G,Image as Terrain,Line,Path,Rect} from 'react-native-svg';
import geography from '../assets/map.json';
import {useLanguage,useTranslate} from './language';
import {gap,mapLabels,regionMapLayout} from './regionMapLayout';
import {regionalGuide,visitName,type RegionalPreferences} from './regionPlan';
import {common,depth,Icon,IconButton,palette,T} from './ui';

type Props={plan:RegionalPreferences;active:number;onPick:(index:number)=>void;height?:number};
export function RegionalMap({plan,active,onPick,height=278}:Props){
  const lang=useLanguage(),tr=useTranslate();
  const [width,setWidth]=useState(0);
  const [close,zoom]=useState(false);
  const {stops}=regionalGuide(plan.id);
  const {pins,left,top,scale,path}=useMemo(()=>regionMapLayout(plan,Math.max(width,190),height,close),[plan,width,height,close]);
  const ruler=rulerFor({x:left+width/(2*scale),y:top+height/(2*scale)},scale,56);
  const anchor=pins.find(p=>p.index===active)?.point;
  const region=geography.regions[plan.id];
  const labels=mapLabels(pins,stops.map(s=>lang==='zh'?s.mapLabelZh:s.location.label),width,height,active);
  return <View style={{gap:8}}>
    <View style={{height,borderRadius:16,overflow:'hidden',backgroundColor:palette.mapSea}}
      onLayout={e=>setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width>0&&<>
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={height}>
          <Rect width={width} height={height} fill={palette.mapSea}/>
          {Array.from({length:Math.ceil(width/44)},(_,i)=>
            <Line key={'X'+i} x1={i*44+12} x2={i*44+12} y1={0} y2={height} stroke={palette.mapRiver} opacity=".3"/>)}
          {Array.from({length:Math.ceil(height/44)},(_,i)=>
            <Line key={'Y'+i} y1={i*44+12} y2={i*44+12} x1={0} x2={width} stroke={palette.mapRiver} opacity=".3"/>)}
          <G transform={'matrix('+scale+' 0 0 '+scale+' '+(-left*scale)+' '+(-top*scale)+')'}>
            {scale<23&&<Terrain href={require('../assets/terrain.jpg')} x={-334} y={-228} width={1390} height={856}
              opacity=".87" preserveAspectRatio="none"/>}
            <Rect x={left} y={top} width={width/scale} height={height/scale} fill={palette.mapVeil}/>
            <MapDetail scale={scale} box={[left,top,width/scale,height/scale]}/>
            <Path d={region} fill={palette.accent} fillOpacity={scale<detailAt?.115:.05}
              stroke={palette.mapEdge} strokeWidth={3.8/scale} strokeLinejoin="round"/>
            {scale<detailAt&&<MapWater scale={scale}/>}
            <Path d={region} fill="none" stroke={palette.mapInk} strokeOpacity=".65" strokeWidth={1.25/scale} strokeLinejoin="round"/>
          </G>
          {scale>24&&anchor&&ruler&&<G pointerEvents="none">
            {[1,2,3,4,5].map(i=><Circle key={i} cx={anchor.x} cy={anchor.y} r={ruler.pixels*2*i}
              stroke={palette.accent} strokeOpacity={.31/i+.055} strokeWidth={1.25} strokeDasharray={i===1?undefined:[3,4]}
              fill={i===1?palette.accent:'none'} fillOpacity={.085}/>)}
          </G>}
          {pins.length>1&&<>
            <Path d={path} fill="none" stroke={palette.mapHalo} strokeWidth={6}/>
            <Path d={path} fill="none" stroke={palette.accent} strokeWidth={3} strokeLinecap="round" strokeDasharray={[4,5]}/>
          </>}
          {pins.map(({center,point,index})=>gap(center,point)>2&&<G key={index}>
            <Line x1={point.x} y1={point.y} x2={center.x} y2={center.y} stroke={palette.mapInk} strokeWidth={1.2}/>
            <Circle cx={point.x} cy={point.y} r={3} fill={palette.mapInk} stroke={palette.mapHalo} strokeWidth={1}/>
          </G>)}
        </Svg>
        {labels.map(({x,y,width:w,height:h,label,index})=>
          <View key={'label'+index} pointerEvents="none" aria-hidden style={{position:'absolute',left:x,top:y,width:w,height:h,borderRadius:999,
            alignItems:'center',justifyContent:'center',backgroundColor:index===active?palette.paper:palette.glassSolid}}>
            <T kind="label" numberOfLines={1} raw style={{fontSize:12,lineHeight:17,color:index===active?palette.accent:palette.deep}}>{label}</T>
          </View>
        )}
        {pins.map(({center,index},i)=>{
          const selected=active===index;
          const name=visitName(stops[index]!,lang);
          const label=labels.find(item=>item.index===index)?.label;
          return <Pressable key={index} accessibilityRole="button" aria-pressed={selected}
            accessibilityLabel={tr('Map stop')+' '+(i+1)+' · '+name+(label&&!name.includes(label)?' · '+label:'')}
            onPress={()=>onPick(index)} style={{position:'absolute',left:center.x-22,top:center.y-22,width:44,height:44,alignItems:'center',justifyContent:'center'}}>
            <View style={[depth.float,{width:selected?40:33,height:selected?40:33,borderRadius:22,borderColor:palette.paper,borderWidth:2.5,
              backgroundColor:selected?palette.accentFill:palette.paper,justifyContent:'center',alignItems:'center'}]}>
              <T kind="card" style={{color:selected?palette.onPhoto:palette.deep,fontSize:selected?17:15}}>{i+1}</T>
            </View>
          </Pressable>;
        })}
      </>}
      <RouteScale ruler={ruler}/>
      <View pointerEvents="none" style={{position:'absolute',left:9,top:10,alignItems:'center',gap:2}}>
        <View style={{transform:[{rotate:(ruler?.north??0)+'deg'}]}}><Icon name="up" size={15} color={palette.deep}/></View><T kind="label" raw style={{fontSize:12,color:palette.deep,lineHeight:16}}>N</T>
      </View>
    </View>
    <View style={common.row}>
      <T kind="small" style={{flex:1}}>{lang==='zh'?'按编号游览。示意位置，入口请以导航为准。':'Visit in number order. Check entrances in Maps.'}</T>
      {pins.length>1&&<IconButton name={close?'shrink':'expand'} label={close?'Show whole region':'Fit stops'} onPress={()=>zoom(v=>!v)} round/>}
    </View>
  </View>;
}
