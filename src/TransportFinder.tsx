import {openLink} from './externalLink';
import {useMemo,useState} from 'react';
import {Pressable,TextInput,View,Keyboard} from 'react-native';
import {setStringAsync} from 'expo-clipboard';
import {useLanguage} from './language';
import {findHubs,hubLabel,hubNotice,terminalFrom,type Hub,type HubKind} from './transport';
import {BookingArt} from './BookingArt';
import {Navigate} from './Navigate';
import {Button,common,depth,Icon,IconButton,palette,Panel,Sheet,T,type IconName} from './ui';

const labels:Record<HubKind,{en:string;zh:string;icon:IconName}>={
  rail:{en:'Rail',zh:'铁路',icon:'train'},air:{en:'Airport',zh:'机场',icon:'plane'},
  metro:{en:'Metro',zh:'地铁',icon:'map'},pier:{en:'Ferry',zh:'码头',icon:'route'},
};
const styleFor=(hub:Hub)=>labels[hub.kind];
function category(h:Hub,zh:boolean){
  if(h.code==='Taiwan Railways TRA')return zh?'台铁':'Taiwan Railways';
  if(h.code.includes('Taiwan HSR'))return zh?'高铁':'Taiwan HSR';
  return styleFor(h)[zh?'zh':'en'];
}
type Options={
  onClose:()=>void;
  openUrl?:(url:string)=>void;
  onPick?:(hub:Hub,address:string)=>void;
  preferred?:string[];
  seed?:string;
};
export function TransportFinder({onClose,onPick,openUrl,preferred,seed=''}:Options){
  const zh=useLanguage()==='zh';
  const [search,query]=useState(seed);
  const [filter,mode]=useState<HubKind|'other'|'all'>('all');
  const [limit,setLimit]=useState(14);
  const [hub,select]=useState<Hub>();
  const [terminal,chooseTerminal]=useState('');
  const [map,directions]=useState(false),[large,enlarge]=useState(false);
  const [note,status]=useState('');
  const rows=useMemo(()=>findHubs(search,filter,preferred),[search,filter,preferred]);
  const heading=zh?'车站与机场':'Stations & airports';
  const choose=(h?:Hub)=>{
    Keyboard.dismiss();status('');select(h);chooseTerminal(h?.kind==='air'?terminalFrom(search)??'':'');
  };
  const launch=openUrl??(url=>void openLink(url).catch(()=>status(zh?'链接暂不可用。':'Couldn’t open this link.')));
  const copy=(value:string)=>void setStringAsync(value).then(ok=>status(ok?(zh?'已复制':'Copied'):(zh?'请长按文字复制':'Select the text to copy it.')))
    .catch(()=>status(zh?'请长按文字复制':'Select the text to copy it.'));
  if(hub){
    const air=hub.kind==='air',type=category(hub,zh);
    const value=terminal.replace(/^T/,'');
    const address=hubLabel(hub,value);
    const notice=hubNotice(hub,zh);
    const code=air&&hub.code?hub.code:undefined;
    const info=hub.kind==='rail'&&/^[a-z]+$/.test(hub.code)?hub.code:undefined;
    const valid=!terminal||/^[1-9][A-E]?$/.test(value);
    if(map)return <Navigate address={address} openUrl={launch} onClose={()=>directions(false)}/>;
    if(large)return <Sheet title={zh?'出示给司机':'Show to driver'} onClose={()=>enlarge(false)} compact>
      <T raw kind="card" style={{fontSize:20,lineHeight:29}}>麻烦送我到</T>
      <T raw selectable kind="title" style={{fontSize:34,lineHeight:49,letterSpacing:1}}>{address}</T>
      <T raw kind="card" style={{fontSize:20,lineHeight:29}}>请帮我确认地点，谢谢！</T>
      <T raw kind="small">{hub.en} · {type}{code?' · '+code:''}</T>
      <Button mode="soft" icon="copy" onPress={()=>copy(address)}>{zh?'复制中文地点':'Copy place'}</Button>
      {!!note&&<T raw kind="label">{note}</T>}
    </Sheet>;
    return <Sheet title={type} compact onClose={onClose} footer={onPick?
      <Button icon="check" disabled={!valid} onPress={()=>onPick(hub,address)} style={{alignSelf:'stretch',minHeight:49}}>
        {zh?'使用这个地点':'Use this place'}
      </Button>:<View style={[common.wrap,{gap:8}]}>
        <Button disabled={!valid} icon="navigate" onPress={()=>directions(true)} style={{flex:1,minWidth:115,paddingHorizontal:8,minHeight:48}}>Navigate</Button>
        <Button disabled={!valid} mode="soft" onPress={()=>enlarge(true)} style={{flex:1,minWidth:118,paddingHorizontal:8,minHeight:48}}>Show to driver</Button>
      </View>}>
      <View style={[depth.card,{borderRadius:22,overflow:'hidden',minHeight:160,padding:16,justifyContent:'space-between',gap:32,backgroundColor:palette.night}]}>
        <BookingArt kind={air?'flight':hub.kind==='rail'?'train':'other'}/>
        <View style={[common.row,{gap:8}]}>
          <Icon name={styleFor(hub).icon} color={palette.onPhoto} size={19}/>
          <T raw style={{color:palette.onPhoto,fontWeight:'600',fontSize:16,lineHeight:22,flex:1}}>{code??info??type}</T>
        </View>
        <View style={{gap:4}}>
          <T raw kind="heading" style={{fontSize:22,lineHeight:28,color:palette.onPhoto}}>{hub.en}</T>
          <T raw selectable style={{fontWeight:'600',fontSize:17,lineHeight:26,color:palette.onPhoto}}>{address}</T>
        </View>
      </View>
      {!!notice&&<Panel style={{backgroundColor:notice.advice?palette.paper:palette.warningPale,gap:4}}>
        <T raw kind="small" style={notice.advice?undefined:{color:palette.warning,fontSize:15,lineHeight:21}}>{notice.text}</T>
        {!!notice.source&&<Button mode="plain" icon="external" onPress={()=>launch(notice.source!)}>{zh?'查看官方信息':'Official notice'}</Button>}
      </Panel>}
      {air?<View style={{gap:8}}>
        <View style={[common.row,{justifyContent:'space-between'}]}>
          <T raw kind="card" style={{flex:1,fontSize:16}}>{zh?'航站楼（选填）':'Terminal (optional)'}</T>
          <TextInput style={[common.input,{fontSize:17,minWidth:0,width:80,textAlign:'center',backgroundColor:palette.paper}]} autoCapitalize="characters"
            placeholderTextColor={palette.muted} maxLength={4} placeholder="T…" accessibilityLabel={zh?'航站楼':'Terminal'}
            value={terminal} onChangeText={v=>{chooseTerminal(v.normalize('NFKC').trim().toUpperCase());status('')}}/>
        </View>
        <T raw kind="small" style={!valid?{color:palette.warning}:undefined}>
          {!valid?(zh?'请按票面填数字或数字加字母，如 2 或 3A。':'Use the number on your ticket, such as 2 or 3A.'):
            zh?'航站楼由你填写。请按航司最新通知核实。':'You supply the terminal. Check the latest information from your airline.'}
        </T>
      </View>:<T raw kind="small">
        {zh?'按票面核对完整站名、方向、日期和入口。':'Check the full name, direction, date and entrance against your ticket.'}
      </T>}
      <View style={common.wrap}>
        <Button mode="plain" icon="search" onPress={()=>choose()}>{zh?'重新选择':'Change place'}</Button>
        <Button mode="plain" disabled={!valid} icon="copy" onPress={()=>copy(address)}>{zh?'复制中文地点':'Copy place'}</Button>
      </View>
      {!!note&&<View accessibilityLiveRegion="polite"><T raw kind="label">{note}</T></View>}
    </Sheet>;
  }
  return <Sheet title={heading} onClose={onClose} compact expanded>
    <View style={[common.row,{paddingHorizontal:12,minHeight:51,gap:8,borderRadius:16,backgroundColor:palette.paper}]}>
      <Icon name="search" color={palette.muted}/>
      <TextInput style={{flex:1,width:0,minWidth:0,minHeight:47,fontSize:16,color:palette.ink}} value={search}
        placeholder={zh?'车站、机场或代码':'Beijingnan, PVG, 虹桥'} accessibilityLabel={zh?'查找车站或机场':'Find a station or airport'}
        placeholderTextColor={palette.muted} autoComplete="off" autoCorrect={false} maxLength={90} returnKeyType="search"
        onChangeText={value=>{query(value);setLimit(14)}}/>
      {!!search&&<IconButton round name="close" label={zh?'清空搜索':'Clear search'} onPress={()=>{query('');setLimit(14)}}/>}
    </View>
    <View style={[common.wrap,{gap:8}]}>
      {(['all','rail','air','other'] as const).map(option=>{
        const title=option==='all'?(zh?'全部':'All'):option==='other'?(zh?'其他':'Other'):labels[option][zh?'zh':'en'];
        return <Pressable key={option} accessibilityRole="button" aria-pressed={filter===option}
          onPress={()=>{mode(option);setLimit(14)}} style={({pressed})=>[common.row,{flexGrow:1,justifyContent:'center',borderRadius:16,paddingHorizontal:8,
            minHeight:44,backgroundColor:filter===option?palette.accentFill:palette.paper,opacity:pressed?.73:1}]}>
          <T raw kind="label" style={{color:filter===option?palette.onPhoto:palette.ink,fontSize:15}}>{title}</T>
        </Pressable>;
      })}
    </View>
    <T raw kind="small">{zh?'本机离线查询。请按车票或登机牌选择完整名称。':
      'Offline lookup. Match the full name on your ticket or boarding pass.'}</T>
    {!rows.length?<Panel>
      <T raw kind="card">{zh?'没有找到匹配的地点':'No matching places'}</T>
      <T raw kind="small">{zh?'试试三个字母的机场代码、拼音或中文名。列表不包含所有站点。':
        'Try a three-letter airport code, pinyin or Chinese. This list covers selected stops.'}</T>
      {filter!=='all'&&<Button mode="soft" onPress={()=>mode('all')}>{zh?'显示全部类型':'Show all types'}</Button>}
      <T raw selectable kind="card">麻烦您帮我确认一下票上的出发地点，谢谢！</T>
      <T raw kind="small">{zh?'可出示这句话请工作人员帮忙核对。':'Please help me check the departure point on my ticket.'}</T>
    </Panel>:<View style={{backgroundColor:palette.paper,borderRadius:22,paddingHorizontal:12}}>
      {rows.slice(0,limit).map((h,i)=>{
        const air=h.kind==='air',code=air&&h.code?h.code+' · ':'';
        const type=category(h,zh);
        return <Pressable key={h.zh} accessibilityRole="button" onPress={()=>choose(h)}
          accessibilityLabel={code+h.en+' · '+h.zh+' · '+type}
          style={({pressed})=>[common.row,{gap:12,paddingVertical:12,minHeight:71,borderTopWidth:i?1:0,borderColor:palette.separator,opacity:pressed?.62:1}]}>
          <View style={{borderRadius:10,backgroundColor:air?palette.violetPale:palette.tint,width:37,height:37,alignItems:'center',justifyContent:'center'}}>
            <Icon name={styleFor(h).icon} size={19} color={air?palette.violet:palette.accent}/>
          </View>
          <View style={{flex:1,gap:4}}>
            <T raw style={{fontSize:16,lineHeight:21,fontWeight:'600'}}>{code}{zh?h.zh:h.en}</T>
            <T raw kind="small">{type} · {zh?h.en:h.zh}</T>
          </View>
          <Icon name="chevron" size={16} color={palette.muted}/>
        </Pressable>;
      })}
    </View>}
    {limit<rows.length&&<Button mode="plain" icon="down" onPress={()=>setLimit(limit+30)}>{zh?'加载更多':'Show more'}</Button>}
  </Sheet>;
}
