import {Pressable,View} from 'react-native';
import {useLanguage} from './language';
import {depth,Icon,palette,T,type IconName} from './ui';

export type QuickActions={onSearch:()=>void;onRoutes:()=>void;onFavorites:()=>void;onRecent:()=>void;onShare:()=>void};
export function TripShortcuts({onSearch,onRoutes,onFavorites,onRecent,onShare}:QuickActions){
  const zh=useLanguage()==='zh';
  const actions:[IconName,string,string,()=>void][]=[
    ['search',zh?'搜索':'Search',zh?'搜索城市和景点':'Search cities and sights',onSearch],
    ['route',zh?'路线':'Routes',zh?'浏览与筛选路线':'Browse and filter routes',onRoutes],
    ['heart',zh?'收藏':'Saved',zh?'收藏夹':'Saved places and routes',onFavorites],
    ['time',zh?'最近':'Recent',zh?'最近浏览':'Recently viewed',onRecent],
    ['share',zh?'分享':'Share',zh?'分享行程':'Share this itinerary',onShare],
  ];
  return <View style={[depth.card,{flexDirection:'row',alignItems:'stretch',borderRadius:22,backgroundColor:palette.paper,padding:4}]}>
    {actions.map(([name,title,label,onPress])=><Pressable key={name} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({pressed})=>[{flex:1,minHeight:56,alignItems:'center',justifyContent:'center',gap:4,borderRadius:16,paddingVertical:4},pressed&&{backgroundColor:palette.tint}]}>
      <Icon name={name} size={20}/><T raw kind="label" style={{fontSize:12,color:palette.ink,textAlign:'center'}}>{title}</T>
    </Pressable>)}
  </View>;
}
