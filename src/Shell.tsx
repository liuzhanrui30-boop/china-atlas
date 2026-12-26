import type {HelperTab} from './providerChoice';
import {useState, type ReactNode} from 'react';
import {Image, Platform, Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useLanguage, useTranslate} from './language';
import {mark, Thumb} from './motion';
import type {PrimaryRoute} from './router';
import {common, Icon, IconButton, palette, radius, T, type IconName} from './ui';

export const barHeight = 52, desktopHeight = 68;
export const tabHeight=(scale:number)=>Platform.OS==='android'&&scale>1.4?Math.ceil(38+30*scale):58;
const tabs: {page: PrimaryRoute; title: string; icon: IconName}[] = [
  {page: 'discover', title: 'Discover', icon: 'explore'},
  {page: 'trips', title: 'Trips', icon: 'trip'},
  {page: 'assistant', title: 'Helper', icon: 'message'},
  {page: 'toolkit', title: 'Toolkit', icon: 'kit'},
];
function useTabs(helperTab:HelperTab){
  const zh=useLanguage()==='zh';
  return helperTab==='translate'?tabs.map(tab=>tab.page==='assistant'?{...tab,title:zh?'翻译':'Translate',icon:'translate' as const}:tab):tabs;
}
type TabProps = {helperTab:HelperTab; current?: PrimaryRoute; onTab: (page: PrimaryRoute) => void};

/** Full-width bar at the bottom of phones and tablets. The page scrolls underneath it. */
export function TabBar({current, helperTab, onTab}: TabProps) {
  const items=useTabs(helperTab);
  const {bottom} = useSafeAreaInsets();
  const t=useTranslate(), {fontScale}=useWindowDimensions();
  const large=Platform.OS==='android'&&fontScale>1.4;
  return <View {...mark('tabbar')} accessibilityRole="tablist" style={[styles.tabBar, {height: tabHeight(fontScale) + bottom, paddingBottom: bottom}]}>
    {items.map(({page, title, icon}) => {
      const selected = current === page;
      const color = selected ? palette.accent : palette.muted;
      return <Pressable key={page} accessibilityRole="tab" accessibilityLabel={t(title)}
        accessibilityShowsLargeContentViewer={Platform.OS==='ios'} accessibilityLargeContentTitle={Platform.OS==='ios'?t(title):undefined} aria-selected={selected} accessibilityState={{selected}} onPress={() => onTab(page)} style={styles.tab}>
        <View key={String(selected)} {...mark(selected && 'pop')}><Icon name={icon} size={25} color={color}/></View>
        {!(Platform.OS==='ios'&&fontScale>1.4)&&<T kind="label" numberOfLines={large?2:1} style={{color, fontSize: 12, lineHeight: 15, textAlign:'center'}}>{title}</T>}
      </Pressable>;
    })}
  </View>;
}

/** Wide screens keep the brand and sections in one bar at the top. */
export function TopBar({current, helperTab, onTab, children}: TabProps & {children: ReactNode}) {
  const items=useTabs(helperTab),t=useTranslate();
  const [frames, setFrames] = useState<Partial<Record<PrimaryRoute, {x: number; width: number}>>>({});
  const frame = current && frames[current];
  const zh = useLanguage() === 'zh';
  return <View {...mark('topbar')} style={styles.topBar}>
    <View style={styles.topInner}>
      <Pressable onPress={() => onTab('discover')} accessibilityRole="button" accessibilityLabel={zh?'China Atlas 首页':'China Atlas home'} style={styles.brand}>
        <Image source={require('../assets/mark.png')} style={styles.mark}/>
        <T raw kind="card" style={{fontSize: 20, lineHeight: 26, letterSpacing: -.6, fontWeight: '700'}}>China Atlas</T>
      </Pressable>
      <View accessibilityRole="tablist" style={styles.topTabs}>
        {frame && <Thumb x={frame.x} y={4} width={frame.width} height={44} style={{backgroundColor: palette.thumb, borderRadius: radius.round, boxShadow: `0 2px 8px ${palette.shadeFar}`}}/>}
        {items.map(({page, title, icon}) => {
          const selected = current === page;
          return <Pressable key={page} accessibilityRole="tab" accessibilityLabel={t(title)} aria-selected={selected} accessibilityState={{selected}} onPress={() => onTab(page)} style={[styles.topTab,page==='assistant'&&styles.helperSlot]}
            onLayout={({nativeEvent: {layout: {x, width}}}) => setFrames(all => all[page]?.x === x && all[page]?.width === width ? all : {...all, [page]: {x, width}})}>
            <Icon name={icon} size={18} color={selected ? palette.accent : palette.soft}/>
            <T kind="label" style={{color: selected ? palette.ink : palette.soft, fontSize: 15}}>{title}</T>
          </Pressable>;
        })}
      </View>
      <View style={[common.row, {gap: 8}]}>{children}</View>
    </View>
  </View>;
}

/** The compact title that appears once a large title or photograph has scrolled away. */
export function PageBar({title, shown, onBack, onTop, children, overPhoto, onPinned}: {onPinned?: (title:string)=>void; overPhoto?: boolean; title: string; shown: boolean; onBack?: () => void; onTop: () => void; children?: ReactNode}) {
  const {top} = useSafeAreaInsets();
  const zh = useLanguage() === 'zh';
  const {width,fontScale} = useWindowDimensions();
  const large=Platform.OS==='ios'&&fontScale>1.4;
  // Pages with their own Back button bring this one in only after theirs has left the screen.
  if (onBack && !shown) return null;
  return <View {...mark('pagebar')} style={[styles.pageBar, {height: barHeight + top, paddingTop: top}, !onBack && !overPhoto && {backgroundColor: palette.bar}, shown && styles.pageBarShown]}>
    <View style={styles.side}>{onBack && <IconButton tone="bare" name="back" label={zh ? '返回上一页' : 'Back to previous page'} onPress={onBack}/>}</View>
    {shown ? <Pressable {...mark('rise')} accessibilityRole="button" accessibilityLabel={(zh ? '回到顶部 · ' : 'Scroll to top · ') + title} onPress={onTop}
      onLayout={onPinned ? event => {
        const {width,height}=event.nativeEvent.layout;
        if(width>0&&height>0) onPinned(title);
      } : undefined}
      accessibilityShowsLargeContentViewer={large} accessibilityLargeContentTitle={large?title:undefined}
      style={{flexShrink: 1, minHeight: 44, minWidth:Platform.OS==='ios'?44:undefined, justifyContent: 'center',alignItems:large?'center':undefined}}>
      {large?<Icon name="up" size={24}/>:<T numberOfLines={1} kind="card" style={{textAlign: 'center', maxWidth: width * .52}}>{title}</T>}
    </Pressable> : <View/>}
    <View style={[styles.side, {justifyContent: 'flex-end'}]}>{children}</View>
  </View>;
}

const styles = StyleSheet.create({
  tabBar: {position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 4, flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 8,
    backgroundColor: palette.glassSolid, borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline},
  tab: {flex: 1, maxWidth: 156, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4},
  topBar: {position: 'absolute', top: 0, left: 0, right: 0, height: desktopHeight, zIndex: 4, backgroundColor: palette.bar,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline},
  topInner: {flex: 1, width: '100%', maxWidth: 1600, alignSelf: 'center', paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12},
  brand: {flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44},
  mark: {width: 34, height: 34, borderRadius: radius.small},
  topTabs: {flexDirection: 'row', backgroundColor: palette.track, borderRadius: radius.round, padding: 4},
  helperSlot: {width:128,justifyContent:'center',paddingHorizontal:8},
  topTab: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.round},
  pageBar: {position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, pointerEvents: 'box-none'},
  pageBarShown: {backgroundColor: palette.bar, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline},
  side: {width: 100, flexDirection: 'row', alignItems: 'center', gap: 8, pointerEvents: 'box-none'},
});
