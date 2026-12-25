import {Image,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {DiscoverPhoto} from './DiscoverPhoto';
import {findRoute} from './routeGuide';
import {type AppRoute} from './router';
import {regionalGuide} from './regionPlan';
import {images} from './regionMedia';
import {savedRegion,lookupPage,type TravelLibrary} from './travelLibrary';
import {Button,common,GroupedList,IconButton,ListRow,Sheet,T} from './ui';

export function RecentPages({library,onClose,change,goto}:{
  library:TravelLibrary;onClose:()=>void;change:(library:TravelLibrary)=>void;goto:(route:AppRoute)=>void;
}){
  const zh=useLanguage()==='zh',t=useTranslate();
  return <Sheet title={zh?'最近浏览':'Recently viewed'} onClose={onClose}>
    <T raw>{zh?'仅在本机记录最近打开的 20 个地区、城市、景点或路线。不会记录搜索词或私人行程。':'This device keeps the last 20 regions, cities, sights and routes you viewed. Searches and private trips stay out of history.'}</T>
    <View style={common.wrap}>
      <Button mode="soft" icon={library.enabled?'privacy':'time'} onPress={()=>change({...library,enabled:!library.enabled,recent:[]})}>
        {library.enabled?(zh?'关闭并清空':'Turn off & clear'):(zh?'开启浏览记录':'Enable history')}
      </Button>
      {!!library.recent.length&&<Button mode="plain" icon="trash" onPress={()=>change({...library,recent:[]})}>{zh?'清空记录':'Clear history'}</Button>}
    </View>
    {!library.recent.length&&<T raw kind="small">{!library.enabled?(zh?'浏览记录已关闭。':'History is off.'):zh?'暂无浏览记录。':'No recently viewed places yet.'}</T>}
    <GroupedList>{library.recent.map(path=>{
      const entry=lookupPage(path);
      if(!entry)return null;
      const {title,route}=entry;
      const [label,icon]=route.name==='city'?['City','pin'] as const:route.name==='region'?['Region','map'] as const:
        route.name==='place'?['Sight','landmark'] as const:['Route','route'] as const;
      return <View key={path} style={[common.row,{paddingRight:8,gap:1}]}>
        <View style={{flex:1}}><ListRow icon={icon} title={title} subtitle={label} onPress={()=>goto(route)}/></View>
        <IconButton name="close" label={(zh?'移除记录 · ':'Forget ')+t(title)} round onPress={()=>change({...library,recent:library.recent.filter(p=>p!==path)})}/>
      </View>;
    })}</GroupedList>
  </Sheet>;
}
export function SavedRoutes({ids,goto,remove}:{
  ids:string[];goto:(route:AppRoute)=>void;remove:(slug:string)=>void;
}){
  const t=useTranslate();
  const zh=useLanguage()==='zh';
  if(!ids.length)return null;
  return <View style={common.stack}>
    <T kind="card">Saved routes</T>
    <GroupedList>{ids.map(id=>{
      const area=savedRegion(id);
      if(area){
        const {region,data}=regionalGuide(area);
        const title=zh?region.chinese:region.name;
        return <View key={id} style={[common.row,{paddingRight:8,gap:1}]}>
          <View style={{flex:1}}><ListRow title={title} subtitle={zh?data.titleZh:data.title}
            leading={<Image source={images[area+'0']!.source} style={{width:50,height:50,borderRadius:16}}/>}
            onPress={()=>goto({name:'journey',id:area})}/></View>
          <IconButton round name="heart" selected label={t('Unsave route')+' · '+title} onPress={()=>remove(id)}/>
        </View>;
      }
      const item=findRoute(id);
      return item&&<View key={id} style={[common.row,{paddingRight:8,gap:1}]}>
        <View style={{flex:1}}><ListRow title={item.name} subtitle={item.days+' '+t('days')}
          leading={<DiscoverPhoto cover={{route:item}} style={{width:50,height:50,borderRadius:16}}/>}
          onPress={()=>goto({name:'route',id})}/></View>
        <IconButton round name="heart" selected label={t('Unsave route')+' · '+t(item.name)} onPress={()=>remove(id)}/>
      </View>;
    })}</GroupedList>
  </View>;
}
