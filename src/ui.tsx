import { Children, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, StatusBar } from 'react-native';
import { isDark, palette, radius, size as type, spacing } from './theme';
import { calm, mark, Rise, Thumb } from './motion';
import { useReducedMotion } from './useReducedMotion';
import {handleBack} from './backOrder';
import {useSheetFocus} from './useSheetFocus';
import { useTranslate } from './language';
import {ScreenObserver} from './screenObserver';
import { Image, Modal, Platform, Pressable, ScrollView, useWindowDimensions, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { MapPinned, Navigation, Route, LocateFixed, Layers3, CloudSun, CircleUserRound, RotateCcw, Maximize2, Minimize2, LifeBuoy, Settings2, Smartphone, MessageCircle, ArrowLeftRight, CircleCheck, QrCode, Send, CalendarPlus, Ticket, Bookmark, Clock3, HandCoins, Ellipsis, RefreshCw, ChevronDown, ChevronUp, Trash2, Download, Printer, FileText, Flag, LockKeyhole, WifiOff, Users, Shield, Heart, Share2, ChevronLeft, Utensils, BedDouble, BookOpen, SlidersHorizontal } from './icons';
import { Camera, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Check, ChevronRight, CircleHelp, Compass, Copy, Globe2, Landmark, List, Map, MapPin, Minus, Plus, Search, ShieldCheck, Briefcase, Timer, TrainFront, Languages, Wallet, X, CalendarDays, Footprints, CloudDownload, Plane, CircleAlert } from './icons';

export {palette, spacing, radius, size} from './theme';
const iosEdgeBack=Platform.OS==='ios'?(require('./edgeBack') as typeof import('./edgeBack')).edgeBack:undefined;
// Native colours, including the sheet's status bar, stay fixed until relaunch.
const lightSheetText=Platform.OS==='ios'&&isDark();
// Shadows stay soft and wide. Dark appearance separates layers by tone instead.
export const depth = StyleSheet.create({
  card: { boxShadow: `0 1px 2px ${palette.shadeNear}, 0 8px 28px ${palette.shadeFar}` },
  float: { boxShadow: `0 1px 3px ${palette.shadeNear}, 0 12px 34px ${palette.shadeLift}` },
  glass: { backgroundColor: palette.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.glassLine },
});
const icons = {
  navigate: Navigation, locate: LocateFixed, route: Route, layers: Layers3, tour: MapPinned, weather: CloudSun,
  account: CircleUserRound, reset: RotateCcw, expand: Maximize2, shrink: Minimize2, rescue: LifeBuoy, settings: Settings2,
  phone: Smartphone, message: MessageCircle, switch: ArrowLeftRight, done: CircleCheck, qr: QrCode,
  submit: ArrowUp, send: Send, addCalendar: CalendarPlus, ticket: Ticket, bookmark: Bookmark, time: Clock3,
  cash: HandCoins, more: Ellipsis, reload: RefreshCw, down: ChevronDown, up: ChevronUp,
  trash: Trash2, download: Download, print: Printer, file: FileText, flag: Flag, lock: LockKeyhole,
  disconnected: WifiOff, people: Users, privacy: Shield,
  photo: Camera, map: Map, pin: MapPin, explore: Compass, trip: Briefcase, help: CircleHelp, kit: ShieldCheck, checklist: List,
  right: ArrowRight, left: ArrowLeft, external: ArrowUpRight, chevron: ChevronRight, search: Search,
  close: X, plus: Plus, minus: Minus, check: Check, copy: Copy, globe: Globe2, landmark: Landmark, train: TrainFront,
  timer: Timer, translate: Languages, wallet: Wallet, calendar: CalendarDays, walk: Footprints,
  offline: CloudDownload, plane: Plane, alert: CircleAlert,
  heart: Heart, share: Share2, back: ChevronLeft, food: Utensils, bed: BedDouble, book: BookOpen, filters: SlidersHorizontal,
};
export type IconName = keyof typeof icons;
export function Icon({ name, size = 19, color = palette.accent, filled = false }: { name: IconName; size?: number; color?: string; filled?: boolean }) {
  const Graphic = icons[name];
  return <Graphic size={size} color={color} strokeWidth={1.8} fill={filled ? color : 'none'} />;
}

const textStyles = StyleSheet.create({
  title: { fontWeight: '700', fontSize: type.title, lineHeight: 41, color: palette.ink, letterSpacing: -.9 },
  heading: { fontWeight: '700', fontSize: type.heading, lineHeight: 28, color: palette.ink, letterSpacing: -.45 },
  card: { color: palette.ink, letterSpacing: -.25, fontWeight: '600', fontSize: type.card, lineHeight: 23 },
  body: { color: palette.soft, fontSize: type.body, lineHeight: 24, letterSpacing: -.08 },
  small: { color: palette.muted, fontSize: type.small, lineHeight: 19 },
  label: { color: palette.accent, fontWeight: '600', fontSize: type.small, lineHeight: 18 },
});
export function T({ children, kind = 'body', style, selectable, raw, numberOfLines, textRef }: {
  textRef?: React.Ref<React.ComponentRef<typeof Text>>; children?: ReactNode; kind?: keyof typeof textStyles; style?: StyleProp<TextStyle>; selectable?: boolean; raw?: boolean; numberOfLines?: number;
}) {
  const translate = useTranslate();
  const observer = useContext(ScreenObserver);
  const header = kind === 'title' || kind === 'heading';
  const content = Children.map(children, child => !raw && typeof child === 'string' ? translate(child) : child);
  return <Text ref={textRef} accessibilityRole={header ? 'header' : undefined} aria-level={kind === 'title' ? 1 : kind === 'heading' ? 2 : undefined}
    onLayout={observer && header ? event => {
      const {width, height} = event.nativeEvent.layout;
      if (width > 0 && height > 0) observer.heading(content?.join('') ?? '');
    } : undefined}
    selectable={selectable} numberOfLines={numberOfLines} style={[textStyles[kind], style]}>{content}</Text>;
}
export function Button({ children, icon, onPress, mode = 'primary', style, disabled }: {
  children: string; icon?: IconName; onPress: () => void; mode?: 'primary' | 'outline' | 'soft' | 'plain' | 'row'; style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  const t=useTranslate();
  const primary = mode === 'primary';
  const row = mode === 'row';
  const color = primary ? palette.onAccent : row ? palette.ink : palette.accent;
  return <Pressable accessibilityRole="button" accessibilityLabel={Platform.OS==='ios'?t(children):undefined} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.button, primary && styles.primary, mode === 'outline' && styles.outline,
      mode === 'soft' && styles.soft, (mode === 'plain' || row) && styles.plain, row && styles.actionRow,
      pressed && { opacity: .82 }, disabled && { opacity: .45 }, style]}>
    {icon && !row && <Icon name={icon} color={color} size={18} />}
    <T kind="label" style={{ color, fontSize: type.note, letterSpacing: -.15, flexShrink: 1, textAlign: row ? 'left' : 'center', lineHeight: 20 }}>{children}</T>
    {row && icon && <Icon name={icon} size={16} />}
  </Pressable>;
}
/** Buttons placed over a photograph use a dark translucent fill. */
export const OnPhoto = createContext(false);
export function IconButton({ name, label, onPress, disabled, selected, tone }: {
  name: IconName; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; round?: boolean; tone?: 'plain' | 'photo' | 'bare';
}) {
  const t = useTranslate();
  const over = useContext(OnPhoto);
  const photo = tone === 'photo' || over && !tone;
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} disabled={disabled} aria-pressed={selected}
    style={({ pressed }) => [styles.iconButton, photo && styles.photoButton, tone === 'bare' && { backgroundColor: 'transparent' },
      !photo && (pressed || selected) && { backgroundColor: palette.tint }, disabled && { opacity: .4 }]}>
    <Icon name={name} size={20} filled={selected} color={photo ? palette.onPhoto : palette.accent} />
  </Pressable>;
}
export function Chip({ label, selected, onPress, disabled, style }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t=useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={Platform.OS==='ios'?t(label):undefined} aria-pressed={selected} accessibilityState={{ selected, disabled }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.chip, Platform.OS!=='web'&&{maxWidth:'100%'}, selected && { borderColor: palette.accent, backgroundColor: palette.tint }, style, (pressed || disabled) && { opacity: disabled ? .45 : .7 }]}>
    <T kind="label" style={{ color: selected ? palette.accent : palette.soft, flexShrink: 1 }}>{label}</T>
    {selected && <Icon name="check" size={13} />}
  </Pressable>;
}
export const ClearNotice = createContext<((value:string)=>void) | undefined>(undefined);
export const SheetNotice = createContext('');

export function Sheet({ title, detail, rawDetail, onClose, onBackDetail, children, fullScreen = false, compact = false, expanded = false, footer, form = false }: {
  title: string; detail?: string; rawDetail?:boolean; onClose: () => void; onBackDetail?:()=>void; children: ReactNode; fullScreen?: boolean; compact?: boolean; expanded?:boolean; footer?:ReactNode; form?:boolean;
}) {
  // Keep the drag machinery out of the initial Discover render.
  const {Animated, PanResponder} = (Platform.OS === 'web'
    ? require('./viewMotion.web') : require('react-native')) as typeof import('react-native');
  const {width,height,fontScale}=useWindowDimensions();
  const mobile=width<620;
  const android=Platform.OS==='android';
  const ios=Platform.OS==='ios';
  const heading=useRef<React.ComponentRef<typeof Text>>(null);
  const largeTitle=(android||ios)&&fontScale>1.4;
  const pin=!!footer&&height>=530&&fontScale<=1.4&&!((android||ios)&&form);
  const insets = useSafeAreaInsets();
  const notice = useContext(SheetNotice);
  const clear = useContext(ClearNotice);
  // A toast from the previous screen must not cover this sheet’s actions.
  useLayoutEffect(()=>{clear?.('')},[clear]);
  const sheetRef=useSheetFocus(useTranslate()(title));
  const reduce=useReducedMotion();
  const web=Platform.OS==='web';
  const slides=mobile||fullScreen;
  // Follows the finger down and carries the sheet away when it is let go.
  const offset=useRef(new Animated.Value(web||reduce?0:height)).current;
  const [away,goAway]=useState(false);
  const leaving=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
  useEffect(()=>{
    if(web||reduce){offset.setValue(0);return;}
    Animated.spring(offset,{toValue:0,damping:27,stiffness:260,useNativeDriver:true}).start();
  },[offset,reduce,web]);
  const leave=(speed=0)=>{
    if(leaving.current)return;
    leaving.current=true;
    // A sheet that steps back to its previous content stays open, so it has to be usable again.
    const finish=()=>{
      if(!mounted.current)return;
      onClose();
      setTimeout(()=>{if(mounted.current){leaving.current=false;goAway(false);offset.setValue(0);}},0);
    };
    if(web?calm():reduce){finish();return;}
    // Keep the modal in front for the entire slide (240 ms) and scrim
    // fade (220 ms). A second tap during exit still hits this same guard.
    if(web){goAway(true);setTimeout(finish,slides?260:220);return;}
    Animated.timing(offset,{toValue:height,duration:Math.max(150,240-speed*50),useNativeDriver:true}).start(finish);
  };
  const exit=useRef(leave);
  exit.current=leave;
  const handleBackRequest=()=>{
    if(ios&&Keyboard.isVisible()){Keyboard.dismiss();return}
    handleBack({detail:android||ios?onBackDetail:undefined,sheet:()=>leave()});
  };
  const currentBack=useRef(handleBackRequest);
  currentBack.current=handleBackRequest;
  const swipe=useMemo(()=>iosEdgeBack?PanResponder.create(iosEdgeBack(()=>currentBack.current())):undefined,[]);
  const pan=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponder:(_,move)=>move.dy>5&&move.dy>Math.abs(move.dx)*1.2,
    onPanResponderMove:(_,move)=>offset.setValue(move.dy>0?move.dy:move.dy/9),
    onPanResponderRelease:(_,move)=>{
      if(move.dy>120||move.dy>30&&move.vy>.6)exit.current(move.vy);
      else if(ios&&reduce)offset.setValue(0);
      else Animated.spring(offset,{toValue:0,damping:24,stiffness:300,useNativeDriver:!web}).start();
    },
    onPanResponderTerminate:()=>offset.setValue(0),
  }),[offset,web,ios,reduce]);
  const fade=offset.interpolate({inputRange:[0,Math.max(1,height)],outputRange:[1,0],extrapolate:'clamp'});
  return <Modal visible animationType="none" transparent statusBarTranslucent={android} navigationBarTranslucent={android} onRequestClose={handleBackRequest}
    onShow={ios?()=>{if(heading.current)AccessibilityInfo.sendAccessibilityEvent(heading.current,'focus')}:undefined}>
    {ios&&fullScreen&&<StatusBar barStyle={lightSheetText?'light-content':'dark-content'}/>}
    <KeyboardAvoidingView {...swipe?.panHandlers} behavior={Platform.OS === 'ios' ? 'padding' : android ? 'height' : undefined} style={[styles.backdrop, slides && { justifyContent: 'flex-end', padding: 0 }, (android||ios)&&!fullScreen&&{paddingTop:insets.top,paddingLeft:insets.left,paddingRight:insets.right}]}>
      <Animated.View {...mark('scrim',away&&'leave=scrim')} style={[StyleSheet.absoluteFill,{backgroundColor:palette.scrim,opacity:fade}]}>
        <Pressable focusable={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={()=>leave()} />
      </Animated.View>
      <Animated.View {...mark(slides?'sheet':'dialog',away&&(slides?'leave=sheet':'leave=dialog'))} style={[styles.sheet, compact && { maxWidth: 420 }, mobile && { maxHeight: '92%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
        expanded && { height: mobile?'92%':'87%' },
        fullScreen && { height: '100%', maxHeight: '100%', maxWidth: '100%', borderRadius: 0, backgroundColor: palette.paper, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        {transform:[{translateY:offset}]}]}>
      <View ref={sheetRef} onAccessibilityEscape={ios?handleBackRequest:undefined} accessibilityViewIsModal style={{flexShrink:1,minHeight:0,height:expanded||fullScreen?'100%':undefined}}>
        <View {...mark('sheet-header')} {...(slides?pan.panHandlers:{})} style={[styles.sheetTop,{backgroundColor:fullScreen?palette.paper:palette.canvas},web&&slides&&({touchAction:'none',cursor:'grab'} as object)]}>
          {mobile && !fullScreen && <View style={styles.grabber} />}
          <View style={styles.sheetHead}>
            <View style={{ flex: 1, gap: 2 }}>
              {!largeTitle&&<T textRef={heading} kind="heading">{title}</T>}
              {!!detail && !largeTitle && <T raw={rawDetail} kind="small">{detail}</T>}
            </View>
            <IconButton name="close" label="Close" onPress={()=>leave()} />
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={ios?'interactive':undefined} contentContainerStyle={[styles.sheetBody,!pin&&slides&&{paddingBottom:Math.max(insets.bottom+16,28)}]}>
          {largeTitle&&<T textRef={heading} kind="heading">{title}</T>}
          {largeTitle&&!!detail&&<T raw={rawDetail} kind="small">{detail}</T>}
          {children}
          {!pin&&footer}
        </ScrollView>
        {pin&&<View style={{paddingHorizontal:16,paddingTop:12,paddingBottom:slides?Math.max(insets.bottom,16):16,gap:8,
          borderTopWidth:StyleSheet.hairlineWidth,borderColor:palette.hairline,backgroundColor:palette.canvas}}>{footer}</View>}
        {!!notice && <View {...mark('toast')} pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.sheetNotice,{bottom:Math.max(insets.bottom,16)}]}><T kind="small" style={{color:palette.onPhoto,fontWeight:'600'}}>{notice}</T></View>}
      </View>
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>;
}
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SegmentedControl<Value extends string>({ options, value, onChange, scrollable = false }: {
  options: readonly Value[]; value: Value; onChange: (value: Value) => void; scrollable?: boolean;
}) {
  const [frames,setFrames]=useState<Record<string,{x:number;width:number}>>({});
  const frame=frames[value];
  const t=useTranslate();
  // Large system text would run the labels into each other, so the row scrolls instead.
  const {fontScale}=useWindowDimensions();
  if (fontScale > 1.3 && (Platform.OS!=='web'||options.length > 2)) scrollable = true;
  const segmentHeight=Platform.OS==='ios'?Math.max(44,Math.ceil(18*fontScale)+12):44;
  const segments = <>
    {frame&&<Thumb x={frame.x} width={frame.width} height={segmentHeight} style={product.thumb}/>}
    {options.map(option => <Pressable key={option} accessibilityRole="tab" accessibilityLabel={Platform.OS==='ios'?t(option):undefined} aria-selected={value === option}
      accessibilityState={{ selected: value === option }} onPress={() => onChange(option)}
      onLayout={({nativeEvent:{layout:{x,width}}})=>setFrames(all=>all[option]?.x===x&&all[option]?.width===width?all:{...all,[option]:{x,width}})}
      style={[product.segment, segmentHeight>44&&{minHeight:segmentHeight}, !scrollable && { flex: 1 }]}>
      <T kind="label" style={{ color: value === option ? palette.ink : palette.soft, letterSpacing: -.1, textAlign: 'center' }}>{option}</T>
    </Pressable>)}
  </>;
  return <View accessibilityRole="tablist" style={product.track}>
    {scrollable ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{segments}</ScrollView>
      : <View style={{flex:1,flexDirection:'row'}}>{segments}</View>}
  </View>;
}

/** A value that moves gently when it changes. */
export function Rolling({ value, children }: { value: string | number; children: ReactNode }) {
  return <View key={value} {...mark('roll')}>{children}</View>;
}
/** Placeholder with the shape of the content that is on its way. */
export function Skeleton({ height = 20, width = '100%', round = radius.small }: { height?: number; width?: number | `${number}%`; round?: number }) {
  return <View aria-hidden {...mark('skeleton')} style={{ height, width, borderRadius: round, backgroundColor: palette.skeleton, overflow: 'hidden' }} />;
}
/** Round check used by every list that can be completed. */
export function CheckMark({ checked, size: diameter = 26 }: { checked: boolean; size?: number }) {
  return <View {...mark(checked && 'check')} style={{ width: diameter, height: diameter, borderRadius: radius.round, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
    borderColor: checked ? palette.successFill : palette.control, backgroundColor: checked ? palette.successFill : 'transparent' }}>
    {checked && <Icon name="check" color={palette.onAccent} size={diameter * .66} />}
  </View>;
}
export { Rise };

export function GroupedList({ children }: { children: ReactNode }) {
  return <View style={product.group}>{Children.toArray(children).map((child, index) =>
    <View key={index} style={index > 0 ? product.separator : undefined}>{child}</View>)}</View>;
}

export function ListRow({ title, rawTitle, subtitle, icon, value, tags, price, warning, onPress, action, leading, trailing }: {
  leading?: ReactNode; trailing?: ReactNode;
  title: string; rawTitle?:boolean; subtitle?: string; icon?: IconName; value?: string; tags?: readonly string[]; price?:string;
  warning?: boolean; onPress?: () => void; action?: ReactNode;
}) {
  const details = <>
    <View style={{ flex: 1, gap: 4 }}>
      <T raw={rawTitle} kind="card">{title}</T>
      {!!subtitle && <T kind="small" style={warning&&!value?{color:palette.warning}:undefined}>{subtitle}</T>}
      {!!tags?.length && <View style={common.wrap}>{tags.slice(0, 2).map(tag =>
        <T key={tag} kind="label" style={[product.tag,!!price&&{maxWidth:'100%'}]}>{tag}</T>)}</View>}
    </View>
    {!!value && <T style={{ maxWidth: '53%', textAlign: 'right', color: warning ? palette.warning : palette.ink }}>{value}</T>}
    {trailing ?? (onPress && <Icon name="chevron" size={16} color={palette.muted} />)}
  </>;
  const content = <>
    {leading}
    {icon && <View style={common.iconTile}><Icon name={icon} size={18} /></View>}
    {price ? <View style={{flex:1,gap:4}}>
      <View style={common.row}>{details}</View>
      <T raw kind="small">{price}</T>
    </View> : details}
  </>;
  return <View style={product.row}>
    {onPress ? <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [product.rowContent, pressed && { backgroundColor: palette.pale }]}>{content}</Pressable>
      : <View style={product.rowContent}>{content}</View>}
    {action && <View style={{ paddingRight: spacing.xs }}>{action}</View>}
  </View>;
}

// The iPhone clock and battery sit over the photo. Keep the shade behind
// them, then fade through the safe-area boundary into the hero.
export function PhotoStatusShade({top}: {top: number}) {
  if (process.env.EXPO_OS !== 'ios') return null;
  return <View pointerEvents="none" accessibilityElementsHidden
    style={{position:'absolute',top:0,left:0,right:0,height:top+spacing.xl}}>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id="status-fade" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={palette.photoInk} stopOpacity={.66}/>
        <Stop offset="0.6" stopColor={palette.photoInk} stopOpacity={.66}/>
        <Stop offset="1" stopColor={palette.photoInk} stopOpacity={0}/>
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#status-fade)"/>
    </Svg>
  </View>;
}

export function PhotoShade({id, strong = false}: {id: string; strong?: boolean}) {
  // On native a two-line trip title can start halfway down the cover.
  // Keep the upper third clear, then protect white captions even over snow.
  const caption = strong && Platform.OS !== 'web';
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#0B1729" stopOpacity={.16}/>
        <Stop offset={caption ? '0.3' : strong ? '0.18' : '0.28'} stopColor="#0B1729" stopOpacity={.01}/>
        <Stop offset={caption ? "0.55" : "0.8"} stopColor="#091729" stopOpacity={caption ? .61 : strong ? .57 : .43}/>
        <Stop offset="1" stopColor="#081426" stopOpacity={.82}/>
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={'url(#'+id+')'}/>
    </Svg>
  </View>;
}

/** How far a page photograph reaches past the padding of the page. */
export const Bleed = createContext({ x: 0, top: 0 });

/** Compact tabs start directly under the fixed bar. Wide pages already have a top gutter. */
export function TabHeading({title,children}: {title:string; children:ReactNode}) {
  const compact=useContext(Bleed).x>0;
  return <View {...mark('tab-heading')} style={[common.wrap,{justifyContent:'space-between'},compact && {marginTop:spacing.sm}]}>
    <T kind="title">{title}</T>
    {children}
  </View>;
}

export function HeroHeader({ illustrated,title, eyebrow, subtitle, rawSubtitle, image, imageLabel, onBack, actions, artwork }: {
  illustrated?:boolean; artwork?: ReactNode;
  title: string; eyebrow?: string; subtitle?: string; rawSubtitle?: boolean; image?: ImageSourcePropType; imageLabel?: string; onBack: () => void; actions?: ReactNode;
}) {
  const {width}=useWindowDimensions();
  const {x,top:above}=useContext(Bleed);
  const compact=width<820;
  const full=x>0,top=full?above:0;
  const fitTitle=compact&&(title.length>21||(/[\u3400-\u9fff]/.test(title)&&title.length>(width<370?7:9)));
  const tall=illustrated?(compact?360:400):image||artwork?(compact?width<360?250:300:340):200;
  return <View {...mark('hero','parallax')} style={[product.hero,{minHeight:tall+top},full&&{marginHorizontal:-x,marginTop:-top,borderRadius:0}]}>
    <View {...mark('photo')} style={StyleSheet.absoluteFill}>
      {artwork}
      {image && <Image source={image} accessibilityLabel={imageLabel} accessible={!!imageLabel}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />}
    </View>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0A1526" stopOpacity={.34} />
          <Stop offset="0.3" stopColor="#0A1526" stopOpacity={0} />
          <Stop offset="0.64" stopColor="#0A1526" stopOpacity={illustrated ? 0 : .42}/>
          <Stop offset="1" stopColor="#081222" stopOpacity={illustrated ? 0 : .9} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#hero-fade)" />
      </Svg>
    </View>
    <OnPhoto.Provider value><View style={[product.heroActions,full&&{paddingTop:Math.max(8,top-(Platform.OS!=='web'?4:16))}]}>
      <IconButton name="back" label="Back" onPress={onBack} />
      <View style={[common.row,{gap:8}]}>{actions}</View>
    </View></OnPhoto.Provider>
    <View testID={illustrated?'illustrated-title':undefined} style={[product.heroText,illustrated&&{paddingTop:0,backgroundColor:palette.artCaption},full&&{paddingHorizontal:20,paddingBottom:24}]} pointerEvents="none">
      {/* Use a single fade anchored to the first line, including wrapped and enlarged titles. */}
      {illustrated && <View style={{position:'absolute',left:0,right:0,top:-64,height:64}}>
        <Svg width="100%" height="100%">
          <Defs><LinearGradient id="caption-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.artCaptionInk} stopOpacity={0}/>
            <Stop offset="1" stopColor={palette.artCaptionInk} stopOpacity={.84}/>
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill="url(#caption-fade)"/>
        </Svg>
      </View>}
      {!!eyebrow&&<T raw kind="label" style={{color:palette.onPhoto,fontSize:type.note,lineHeight:20}}>{eyebrow}</T>}
      <T kind="title" style={{ color: palette.onPhoto, ...(fitTitle?{fontSize:type.large,lineHeight:33,letterSpacing:-.6}:{}) }}>{title}</T>
      {!!subtitle && <T raw={rawSubtitle} style={{ color: palette.onPhoto,opacity:.94,fontSize:type.note,lineHeight:21,fontWeight:'500' }}>{subtitle}</T>}
    </View>
  </View>;
}

export function KeyFactsBar({ facts }: { facts: readonly { label: string; value: string; icon: IconName }[] }) {
  // A narrow screen or larger text needs the full width for each fact.
  const {width, fontScale} = useWindowDimensions();
  const stacked = width / fontScale < 440;
  return <View testID="city-facts" style={[product.group, !stacked && { flexDirection: 'row' }]}>
    {facts.map(({ label, value, icon }, index) => <View key={label} testID={'city-fact-'+index} style={[product.fact, !stacked && {flex:1}, stacked && { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, index > 0 && { [stacked ? 'borderTopWidth' : 'borderLeftWidth']: 1, borderColor: palette.separator }]}>
      <Icon name={icon} size={20} /><T kind="small" style={stacked && {flex: 2}}>{label}</T><T kind="label" style={[{ color: palette.ink, fontSize: type.note, lineHeight: 20 }, stacked && {flex: 3, textAlign: 'right'}]}>{value}</T>
    </View>)}
  </View>;
}

export function Callout({ title, children, tone = 'info' }: { title?: string; children: string; tone?: 'info' | 'warning' }) {
  const color = palette[tone];
  return <View style={[product.callout, { backgroundColor: tone === 'warning' ? palette.warningPale : palette.infoPale }]}>
    <Icon name={tone === 'warning' ? 'alert' : 'help'} color={color} />
    <View style={{ flex: 1, gap: 4 }}>
      {!!title && <T kind="card" style={{ color }}>{title}</T>}<T>{children}</T>
    </View>
  </View>;
}

export function StickyBottomBar({ label, icon, onPress }: { label: string; icon?: IconName; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return <View {...mark('bottom-bar')} style={[product.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}><Button icon={icon} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }} onPress={onPress}>{label}</Button></View>;
}

export function ActionSheet({ title, actions, onClose }: {
  title: string; actions: readonly { label: string; icon?: IconName; section?: string; onPress: () => void }[]; onClose: () => void;
}) {
  const sections = [...new Set(actions.map(action => action.section ?? ''))];
  return <Sheet title={title} onClose={onClose} compact>{sections.map(section => <View key={section} style={{ gap: 8 }}>
    {!!section && <T kind="card" style={{ paddingLeft: 4 }}>{section}</T>}
    <GroupedList>{actions.filter(action => (action.section ?? '') === section).map(action => <ListRow key={action.label} title={action.label} icon={action.icon}
      onPress={() => { onClose(); action.onPress(); }} />)}</GroupedList>
  </View>)}</Sheet>;
}

export function EmptyState({ icon = 'explore', title, detail, action }: {
  icon?: IconName; title: string; detail?: string; action?: { label: string; onPress: () => void };
}) {
  return <View style={product.empty}>
    <View style={common.iconTile}><Icon name={icon} /></View><T kind="heading">{title}</T>
    {!!detail && <T style={{ textAlign: 'center' }}>{detail}</T>}
    {action && <Button style={{ alignSelf: 'center' }} onPress={action.onPress}>{action.label}</Button>}
  </View>;
}

const product = StyleSheet.create({
  track: { backgroundColor: palette.track, borderRadius: radius.round, flexDirection: 'row', padding: 4 },
  segment: { borderRadius: radius.round, minWidth: 44, minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  thumb: { backgroundColor: palette.thumb, borderRadius: radius.round, boxShadow: `0 1px 2px ${palette.shadeNear}, 0 3px 10px ${palette.shadeFar}` },
  group: { backgroundColor: palette.paper, borderRadius: radius.card, ...depth.card, overflow: 'hidden' },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 56 },
  tag: { backgroundColor: palette.pale, paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: radius.small, color: palette.soft },
  hero: { backgroundColor: palette.night, borderRadius: radius.card, overflow: 'hidden', justifyContent: 'space-between' },
  heroActions: { padding: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroText: { padding: spacing.md, paddingBottom: spacing.lg, gap: 4 },
  fact: { flexShrink: 0, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, gap: 4, alignItems: 'flex-start' },
  callout: { flexDirection: 'row', borderRadius: radius.image, gap: spacing.sm, padding: spacing.md },
  bottomBar: { backgroundColor: palette.bar, paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline },
  empty: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.huge, gap: spacing.sm },
});

export const common = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stack: { gap: 12 }, section: { gap: 24 },
  input: { color: palette.ink, minHeight: 48, fontSize: type.body, paddingHorizontal: 16, borderWidth: 1, borderColor: palette.line, borderRadius: radius.image, backgroundColor: palette.paper },
  rule: { borderBottomColor: palette.hairline, borderBottomWidth: StyleSheet.hairlineWidth },
  badge: { backgroundColor: palette.tint, alignSelf: 'flex-start', borderRadius: radius.round, paddingHorizontal: 12, paddingVertical: 4 },
  iconTile: { width: 40, height: 40, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.tint },
});
const styles = StyleSheet.create({
  panel: { ...depth.card, backgroundColor: palette.paper, borderRadius: radius.card, padding: spacing.md, gap: spacing.md },
  button: { flexDirection: 'row', minWidth: 44, minHeight: 46, maxWidth: '100%', paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: radius.round, alignSelf: 'flex-start' },
  primary: { backgroundColor: palette.accentFill },
  outline: { backgroundColor: palette.track },
  soft: { backgroundColor: palette.tint },
  plain: { paddingHorizontal: 0, minHeight: 44 },
  actionRow: { alignSelf: 'stretch', justifyContent: 'space-between' },
  chip: { minWidth: 44, minHeight: 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: radius.round, borderColor: palette.line, backgroundColor: palette.paper },
  iconButton: { width: 44, height: 44, borderRadius: radius.round, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.track },
  photoButton: { backgroundColor: palette.photoGlass, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.photoLine },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { ...depth.float, width: '100%', maxWidth: 645, maxHeight: '91%', backgroundColor: palette.canvas, borderRadius: radius.card, overflow: 'hidden' },
  sheetTop: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  grabber: { alignSelf: 'center', width: 38, height: 5, backgroundColor: palette.control, opacity: .6, borderRadius: radius.round, marginTop: 8, marginBottom: -4 },
  sheetBody: { gap: 16, padding: 16, paddingBottom: 24 },
  sheetNotice: { position: 'absolute', alignSelf: 'center', maxWidth: '88%', backgroundColor: palette.toast, borderRadius: radius.round, paddingHorizontal: 16, paddingVertical: 12 },
});
