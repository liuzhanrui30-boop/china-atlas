import {useMemo,useRef,useState} from 'react';
import {Platform,Pressable,View} from 'react-native';
import type Svg from 'react-native-svg';
import {PassArt,passLayout} from './PassArt';
import {ticketGates} from './wayfinding';
import {passDays,passPages,ticketPage,localizeCard,questions,type ExportSource} from './dayPass';
import {toChinese,useLanguage} from './language';
import {displayDate} from './dateText';
import {formatDate} from './planner';
import {savePassImage} from './sendFile';
import {common,depth,palette,Button,Icon,IconButton,Sheet,T} from './ui';

function raster(svg:Svg,height:number){
  return new Promise<string>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('No image available')),9000);
    try{
      svg.toDataURL(value=>{
        clearTimeout(timer);
        if(!value?.startsWith('iVBOR')){reject(new Error('Image export failed'));return}
        resolve(value);
      },{width:1170,height:height*3});
    }catch(error){clearTimeout(timer);reject(error)}
  });
}
export function PassSheet({source,initial,onClose,onBack}:{
  source:ExportSource;initial:number;onClose:()=>void;onBack:()=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const items=useMemo(()=>passPages(passDays(source)),[source]);
  const [pos,select]=useState(()=>Math.max(0,items.findIndex(p=>p.day===initial+1)));
  const [list,pick]=useState(false);
  const [size,setSize]=useState(0),[busy,wait]=useState(false);
  const [result,notice]=useState('');
  const svg=useRef<Svg>(null);
  const [choices,update]=useState<Record<string,string>>({});
  const [gate,selectGate]=useState<string>();
  const page=ticketPage(items[pos]??items[0]!,choices);
  const item=zh?localizeCard(page,toChinese):page;
  const group=gate?ticketGates[gate]:undefined;
  const useGate=(pin:string)=>{if(gate)update(v=>({...v,[gate]:pin}));notice('');selectGate(undefined)};
  const {height}=passLayout(item);
  const day=(n:number)=>zh?'第 '+n+' 天':'Day '+n;
  const part=item.pages>1?(zh?' · 第 '+item.page+'/'+item.pages+' 张':' · Part '+item.page+' of '+item.pages):'';
  const jump=(i:number)=>{notice('');select(i);pick(false)};
  const web=Platform.OS==='web';
  async function save(){
    if(busy||!svg.current)return;
    wait(true);notice('');
    try{
      const data=await raster(svg.current,height);
      await savePassImage('China-Atlas-'+item.date+(item.pages>1?'-'+item.page:''),data);
      if(web)notice(zh?'已请求下载。请在下载列表查看图片。':'Check Downloads for your image.');
    }catch{notice(zh?'无法保存，可截屏留存。':'Image unavailable. Try a screenshot instead.')}
    finally{wait(false)}
  }
  const title=zh?'每日路线卡':'Day card';
  if(group&&gate)return <Sheet title={zh?'核对票面地点':'Match your ticket'} onClose={()=>selectGate(undefined)} compact>
    <T raw>{zh?group.zh:group.en}</T>
    <T raw kind="small">{zh?'只用于本次制图，不会更改行程或预订。':'For this image only. Your itinerary and reservations stay unchanged.'}</T>
    {group.list.map(g=><Button key={g.pin} mode={choices[gate]===g.pin?'soft':'outline'}
      style={{alignSelf:'stretch'}} onPress={()=>useGate(g.pin)}>{zh?g.zh:g.en+'\n'+g.pin}</Button>)}
    <Button mode="plain" onPress={()=>useGate('')}>{zh?'只保留核对提醒':'Keep the ticket reminder'}</Button>
  </Sheet>;
  if(list)return <Sheet title={zh?'选择一天':'Choose a day'} onClose={()=>pick(false)} compact>
    {items.map((p,i)=>p.page===1&&<Button key={i} mode={item.day===p.day?'soft':'outline'} style={{alignSelf:'stretch'}}
      onPress={()=>jump(i)}>{day(p.day)+' · '+formatDate(p.date,false,lang)+' · '+(zh?p.local:p.title)}</Button>)}
  </Sheet>;
  return <Sheet title={title} onClose={onClose} compact footer={<>
    {!!result&&<View accessibilityLiveRegion="polite"><T raw kind="small">{result}</T></View>}
    <Button style={{alignSelf:'stretch'}} disabled={busy||!size} icon={web?'download':'share'} onPress={save}>
      {busy?(zh?'正在生成…':'Preparing…'):web?(zh?'下载图片':'Download image'):(zh?'保存或分享图片':'Save or share image')}
    </Button>
  </>}>
    <View style={[common.row,{gap:8}]}>
      <IconButton name="back" round label={zh?'上一张路线卡':'Previous card'} onPress={()=>jump(pos-1)} disabled={busy||pos===0}/>
      <Pressable onPress={()=>pick(true)} accessibilityRole="button" accessibilityLabel={zh?'选择一天':'Choose a day'}
        disabled={busy} style={[common.row,{flex:1,minHeight:44,justifyContent:'center',gap:4}]}>
        <T raw kind="label" style={{color:palette.accent,textAlign:'center',flexShrink:1}}>{day(item.day)+' · '+formatDate(item.date,false,lang)+part}</T>
        <Icon name="down" size={15} color={palette.accent}/>
      </Pressable>
      <IconButton name="chevron" round label={zh?'下一张路线卡':'Next card'} onPress={()=>jump(pos+1)} disabled={busy||pos>=items.length-1}/>
    </View>
    {item.rows.filter(r=>r.gate).map((r,i)=><Button key={r.gate!+i} mode="soft" icon="ticket" disabled={busy}
      style={{alignSelf:'stretch'}} onPress={()=>selectGate(r.gate)}>{(choices[r.gate!]?(zh?'更换地点':'Change gate'):(zh?'核对票面地点':'Match your ticket'))+
        (item.rows.length>1?' · '+r.name:'')}</Button>)}
    <View style={[depth.card,{borderRadius:22,backgroundColor:palette.paper}]}
      onLayout={e=>setSize(Math.floor(e.nativeEvent.layout.width))}>
      <View accessible accessibilityRole="image"
        accessibilityLabel={[displayDate(item.date,lang),item.title,item.local,...item.rows.flatMap(r=>[r.hint,r.name,r.pin]),...questions[item.phrase]].join(' · ')}
        style={{borderRadius:22,overflow:'hidden'}}>
        {size>0&&<PassArt key={item.date+'-'+item.page+item.rows.map(r=>r.pin).join('|')} value={item} zh={zh} inner={svg} scale={size/390}/>}
      </View>
    </View>
    <T kind="small" raw>{zh?'图片含日期、公共地点和建议安排。私人预订、酒店地址和备注不在图内。请核对票面时间与入口。':'The image shows dates and public stops. Bookings, hotel addresses and notes stay private. Check gates and times on your ticket.'}</T>
    <Button mode="plain" icon="back" disabled={busy} onPress={onBack}>{zh?'其他离线选项':'More offline options'}</Button>
  </Sheet>;
}
