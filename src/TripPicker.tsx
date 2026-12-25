import {useHiddenHelper} from './providerChoice';
import {Image,Pressable,View} from 'react-native';
import {cityPhotos} from './cityPhotos';
import {tripRange} from './dates';
import {useLanguage,useTranslate} from './language';
import {StopArt} from './StopArt';
import {regionalDays} from './regionPlan';
import {hubTitle,type HubTrip} from './tripHub';
import {Button,common,Icon,palette,Panel,radius,Sheet,T,TabHeading} from './ui';

function art(row:HubTrip){
  const style={height:53,width:53,borderRadius:radius.image};
  if(row.kind==='region')return <StopArt stop={row.item.plan.id+row.item.plan.order[0]} style={style}/>;
  return <Image accessible={false} source={cityPhotos[row.item.trip.days[0]!.city]} style={style}/>;
}

type TripListProps = {items: HubTrip[]; selected?: string; onSelect: (row: HubTrip) => void};

function TripList({items, selected, onSelect}: TripListProps) {
  const language=useLanguage(),zh=language==='zh',t=useTranslate();
  const sections=[['now',zh?'正在旅行':'In progress'],['next',zh?'即将出发':'Upcoming'],['previous',zh?'已结束':'Past trips']] as const;
  return <>
    {sections.map(([key,title])=>{
      const rows=items.filter(x=>x.phase===key);
      return !!rows.length&&<View key={key} style={{gap:8}}>
        <T kind="label" raw>{title}</T>
        <Panel style={{gap:0,paddingVertical:0,paddingHorizontal:12}}>
          {rows.map((row,index)=>{
            const isSelected=row.key===selected;
            const name=hubTitle(row,zh,t);
            const days=row.kind==='region'?regionalDays(row.item.plan).length:row.item.trip.days.length;
            const dates=(row.kind==='city' && row.item.trip.preferences.flexible ? zh?'暂定 · ':'Tentative · ' : '')+
              tripRange(row.start,row.end,language)+(zh?' · '+days+' 天':' · '+days+(days===1?' day':' days'));
            return <View key={row.key}>
              {index>0&&<View style={common.rule}/>}
              <Pressable accessibilityRole="button" accessibilityLabel={name+' · '+dates}
                accessibilityState={{selected:isSelected}} onPress={()=>onSelect(row)}
                style={({pressed})=>[common.row,{gap:12,paddingVertical:12},pressed&&{opacity:.62}]}>
                {art(row)}
                <View style={{flex:1,gap:3}}>
                  <T raw kind="card" style={{fontSize:16,lineHeight:21}}>{name}</T>
                  <T raw kind="small">{dates}</T>
                </View>
                <Icon name={isSelected?'done':'chevron'} color={isSelected?palette.accent:palette.muted} size={isSelected?22:16}/>
              </Pressable>
            </View>;
          })}
        </Panel>
      </View>;
    })}
  </>;
}

export function TripsHome({items, onSelect, onNew, onRoutes, drafts}: TripListProps & {
  onNew: () => void; onRoutes: () => void; drafts?: React.ReactNode;
}) {
  const zh = useLanguage() === 'zh';
  return <View style={{gap: 16}}>
    <TabHeading title="Trips">
      {(items.length > 0 || !!drafts) && <Button icon="plus" onPress={onNew}>New trip</Button>}
    </TabHeading>
    {!items.length && !drafts ? <View style={{gap: 16, alignItems: 'center'}}>
      <Image accessible={false} source={cityPhotos.guilin} style={{width: '100%', height: 248, borderRadius: radius.card}}/>
      <T raw style={{textAlign: 'center'}}>{zh ? '选好城市和日期，就能安排每天的行程。' : 'Choose cities and dates to plan each day.'}</T>
      <Button icon="calendar" style={{alignSelf: 'stretch'}} onPress={onNew}>Plan a trip</Button>
      <Button mode="plain" onPress={onRoutes}>Featured routes</Button>
    </View> : <>
      <TripList items={items} onSelect={onSelect}/>
      {drafts}
    </>}
  </View>;
}

export function TripPicker({items,selected,onClose,onSelect,onNew}:{
  items:HubTrip[];selected?:string;onClose:()=>void;onSelect:(row:HubTrip)=>void;onNew:()=>void;
}){
  const zh = useLanguage() === 'zh';
  return <Sheet title="My trips" detail={useHiddenHelper()?undefined:zh?'地图和小助手会切换到所选行程。':'The map and Helper use the trip you choose.'} onClose={onClose}>
    <TripList {...{items, selected, onSelect}}/>
    <Button mode="soft" icon="plus" onPress={onNew}>New trip</Button>
  </Sheet>;
}
