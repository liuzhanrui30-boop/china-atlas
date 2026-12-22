import { Children, createContext, useContext, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native';
import {useSheetFocus} from './useSheetFocus';
import { useTranslate } from './language';
import { Image, Modal, Platform, Pressable, ScrollView, useWindowDimensions, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { MapPinned, Navigation, Route, LocateFixed, Layers3, CloudSun, CircleUserRound, RotateCcw, Maximize2, Minimize2, LifeBuoy, Settings2, Smartphone, MessageCircle, ArrowLeftRight, CircleCheck, QrCode, Send, CalendarPlus, Ticket, Bookmark, Sparkle, Clock3, HandCoins, Ellipsis, RefreshCw, WandSparkles, ChevronDown, ChevronUp, Trash2, Download, Printer, FileText, Flag, LockKeyhole, WifiOff, Users, Shield, Heart, Share2, ChevronLeft, Utensils, BedDouble, BookOpen, SlidersHorizontal } from 'lucide-react-native';
import { Camera, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Check, ChevronRight, CircleHelp, Compass, Copy, Globe2, Landmark, List, Map, MapPin, Minus, Plus, Search, ShieldCheck, Sparkles, Briefcase, Timer, TrainFront, Languages, Wallet, X, CalendarDays, Footprints, CloudDownload, Plane, CircleAlert } from 'lucide-react-native';

export const palette = {
  canvas: '#F4F6FA', paper: '#FFFFFF', ink: '#101622', soft: '#424F60', muted: '#596575', line: '#E0E5EC',
  green: '#0063DF', forest: '#103263', tint: '#E8F2FF', pale: '#F1F4F8', orange: '#B14316', orangePale: '#FFF0E6',
  success: '#08744D', successPale: '#E2F6ED', warning: '#9B4018', warningPale: '#FFF0E2',
  info: '#085DC9', infoPale: '#EBF4FF', separator: '#E7EAF0', scrim: 'rgba(13, 27, 46, 0.36)',
};
export const spacing = { xs: 8, sm: 16, md: 24, lg: 32 } as const;
export const radius = { card: 24, group: 21, image: 16 } as const;
export const depth = StyleSheet.create({
  card: { boxShadow: '0 2px 4px rgba(16,33,55,0.025), 0 6px 24px rgba(16,33,55,0.055)' },
  float: { boxShadow: '0 2px 5px rgba(12,34,66,0.06), 0 6px 18px rgba(12,34,66,0.14)' },
  glass: { backgroundColor: 'rgba(255,255,255,.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,.68)' },
});
const icons = {
  navigate: Navigation, locate: LocateFixed, route: Route, layers: Layers3, tour: MapPinned, weather: CloudSun,
  account: CircleUserRound, reset: RotateCcw, expand: Maximize2, shrink: Minimize2, rescue: LifeBuoy, settings: Settings2,
  phone: Smartphone, message: MessageCircle, switch: ArrowLeftRight, done: CircleCheck, qr: QrCode,
  submit: ArrowUp, send: Send, addCalendar: CalendarPlus, ticket: Ticket, bookmark: Bookmark, shine: Sparkle, time: Clock3,
  cash: HandCoins, more: Ellipsis, reload: RefreshCw, magic: WandSparkles, down: ChevronDown, up: ChevronUp,
  trash: Trash2, download: Download, print: Printer, file: FileText, flag: Flag, lock: LockKeyhole,
  disconnected: WifiOff, people: Users, privacy: Shield,
  photo: Camera, map: Map, pin: MapPin, explore: Compass, trip: Briefcase, help: CircleHelp, kit: ShieldCheck, checklist: List,
  right: ArrowRight, left: ArrowLeft, external: ArrowUpRight, chevron: ChevronRight, search: Search,
  close: X, plus: Plus, minus: Minus, check: Check, copy: Copy, globe: Globe2, landmark: Landmark, train: TrainFront,
  timer: Timer, spark: Sparkles, translate: Languages, wallet: Wallet, calendar: CalendarDays, walk: Footprints,
  offline: CloudDownload, plane: Plane, alert: CircleAlert,
  heart: Heart, share: Share2, back: ChevronLeft, food: Utensils, bed: BedDouble, book: BookOpen, filters: SlidersHorizontal,
};
export type IconName = keyof typeof icons;
export function Icon({ name, size = 19, color = palette.green, filled = false }: { name: IconName; size?: number; color?: string; filled?: boolean }) {
  const Graphic = icons[name];
  return <Graphic size={size} color={color} strokeWidth={1.8} fill={filled ? color : 'none'} />;
}

const textStyles = StyleSheet.create({
  title: { fontWeight: '700', fontSize: 34, lineHeight: 41, color: palette.ink, letterSpacing: -1.05 },
  heading: { fontWeight: '700', fontSize: 22, lineHeight: 28, color: palette.ink, letterSpacing: -.35 },
  card: { color: palette.ink, letterSpacing: -.18, fontWeight: '600', fontSize: 17, lineHeight: 23 },
  body: { color: palette.soft, fontSize: 16, lineHeight: 24 },
  small: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  label: { color: palette.green, fontWeight: '600', fontSize: 13, lineHeight: 18, letterSpacing: .06 },
});
export function T({ children, kind = 'body', style, selectable, raw, numberOfLines }: {
  children?: ReactNode; kind?: keyof typeof textStyles; style?: StyleProp<TextStyle>; selectable?: boolean; raw?: boolean; numberOfLines?: number;
}) {
  const translate = useTranslate();
  return <Text accessibilityRole={kind === 'title' ? 'header' : undefined} selectable={selectable} numberOfLines={numberOfLines} style={[textStyles[kind], style]}>{Children.map(children, child => !raw && typeof child === 'string' ? translate(child) : child)}</Text>;
}
export function Button({ children, icon, onPress, mode = 'primary', style, disabled }: {
  children: string; icon?: IconName; onPress: () => void; mode?: 'primary' | 'outline' | 'soft' | 'plain'; style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  const primary = mode === 'primary';
  const color = primary ? '#FFFFFF' : palette.green;
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.button, primary && styles.primary, mode === 'outline' && styles.outline,
      mode === 'soft' && styles.soft, mode === 'plain' && styles.plain,
      pressed && { opacity: .72 }, disabled && { opacity: .45 }, style]}>
    {icon && <Icon name={icon} color={color} size={18} />}
    <T kind="label" style={{ color, fontSize: 15, fontWeight: '600', letterSpacing: -.12, flexShrink: 1, textAlign: 'center', lineHeight: 19 }}>{children}</T>
  </Pressable>;
}
export function IconButton({ name, label, onPress, disabled, selected, round }: {
  name: IconName; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; round?: boolean;
}) {
  const t = useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} disabled={disabled} aria-pressed={selected}
    style={({ pressed }) => [styles.iconButton, round && { borderRadius: 22 }, (pressed || selected) && { backgroundColor: palette.tint }, disabled && { opacity: .4 }]}>
    <Icon name={name} size={20} filled={selected} />
  </Pressable>;
}
export function Chip({ label, selected, onPress, disabled, style }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" aria-pressed={selected} accessibilityState={{ selected, disabled }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.chip, selected && { borderColor: palette.green, backgroundColor: palette.tint }, style, (pressed || disabled) && { opacity: disabled ? .45 : .7 }]}>
    <T kind="label" style={{ color: selected ? palette.green : palette.soft, letterSpacing: 0, flexShrink: 1 }}>{label}</T>
    {selected && <Icon name="check" size={13} />}
  </Pressable>;
}
export const SheetNotice = createContext('');

export function Sheet({ title, detail, onClose, children, fullScreen = false, compact = false, expanded = false, footer }: {
  title: string; detail?: string; onClose: () => void; children: ReactNode; fullScreen?: boolean; compact?: boolean; expanded?:boolean; footer?:ReactNode;
}) {
  const {width,height,fontScale}=useWindowDimensions();
  const mobile=width<620;
  const pin=!!footer&&height>=530&&fontScale<=1.4;
  const insets = useSafeAreaInsets();
  const notice = useContext(SheetNotice);
  const sheetRef=useSheetFocus(useTranslate()(title));
  return <Modal visible animationType="fade" transparent onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, (mobile || fullScreen) && { justifyContent: 'flex-end', padding: 0 }]}>
      <Pressable focusable={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View ref={sheetRef} accessibilityViewIsModal style={[styles.sheet, compact && { maxWidth: 420 }, mobile && { maxHeight: '90%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 22 },
        expanded && { height: mobile?'90%':'87%' },
        fullScreen && { height: '100%', maxHeight: '100%', maxWidth: '100%', borderRadius: 0, backgroundColor: palette.paper, paddingTop: insets.top },
        (mobile || fullScreen) && { paddingBottom: Math.max(insets.bottom, 20) }]}>
        {mobile && !fullScreen && <View style={{ alignSelf: 'center', width: 38, height: 5, backgroundColor: '#CDD3DA', borderRadius: 4, marginTop: 9, marginBottom: -6 }} />}
        <View style={styles.sheetHead}>
          <View style={{ flex: 1 }}>
            <T kind="heading">{title}</T>
              {!!detail && <T kind="small">{detail}</T>}
          </View>
          <IconButton name="close" round label="Close" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>
          {children}
          {!pin&&footer}
        </ScrollView>
        {pin&&<View style={{paddingHorizontal:17,paddingTop:12,paddingBottom:mobile?0:15,gap:8,
          borderTopWidth:1,borderColor:palette.line,backgroundColor:palette.canvas}}>{footer}</View>}
        {!!notice && <View accessibilityLiveRegion="polite" style={{ padding: 12, backgroundColor: palette.tint }}><T kind="small">{notice}</T></View>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SegmentedControl<Value extends string>({ options, value, onChange, scrollable = false }: {
  options: readonly Value[]; value: Value; onChange: (value: Value) => void; scrollable?: boolean;
}) {
  const segments = options.map(option => <Pressable key={option} accessibilityRole="tab" aria-selected={value === option}
    accessibilityState={{ selected: value === option }} onPress={() => onChange(option)}
    style={[product.segment, !scrollable && { flex: 1 }, value === option && product.activeSegment]}>
    <T kind="label" style={{ color: value === option ? palette.ink : palette.soft, letterSpacing: -.1, textAlign: 'center' }}>{option}</T>
  </Pressable>);
  return <View accessibilityRole="tablist" style={product.track}>
    {scrollable ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{segments}</ScrollView> : segments}
  </View>;
}

export function GroupedList({ children }: { children: ReactNode }) {
  return <View style={product.group}>{Children.toArray(children).map((child, index) =>
    <View key={index} style={index > 0 ? product.separator : undefined}>{child}</View>)}</View>;
}

export function ListRow({ title, subtitle, icon, value, tags, warning, onPress, action, leading, trailing }: {
  leading?: ReactNode; trailing?: ReactNode;
  title: string; subtitle?: string; icon?: IconName; value?: string; tags?: readonly string[];
  warning?: boolean; onPress?: () => void; action?: ReactNode;
}) {
  const content = <>
    {leading}
    {icon && <View style={common.iconTile}><Icon name={icon} size={18} /></View>}
    <View style={{ flex: 1, gap: 4 }}>
      <T kind="card">{title}</T>
      {!!subtitle && <T kind="small">{subtitle}</T>}
      {!!tags?.length && <View style={common.wrap}>{tags.slice(0, 2).map(tag =>
        <T key={tag} kind="label" style={product.tag}>{tag}</T>)}</View>}
    </View>
    {!!value && <T style={{ maxWidth: '53%', textAlign: 'right', color: warning ? palette.warning : palette.ink }}>{value}</T>}
    {trailing ?? (onPress && <Icon name="chevron" size={16} color={palette.muted} />)}
  </>;
  return <View style={product.row}>
    {onPress ? <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [product.rowContent, pressed && { backgroundColor: palette.pale }]}>{content}</Pressable>
      : <View style={product.rowContent}>{content}</View>}
    {action && <View style={{ paddingRight: spacing.xs }}>{action}</View>}
  </View>;
}

export function PhotoShade({id, strong = false}: {id: string; strong?: boolean}) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#0B1729" stopOpacity={.09}/>
        <Stop offset={strong ? '.18' : '.28'} stopColor="#0B1729" stopOpacity={.01}/>
        <Stop offset=".8" stopColor="#091729" stopOpacity={strong ? .57 : .43}/>
        <Stop offset="1" stopColor="#081426" stopOpacity={.82}/>
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={'url(#'+id+')'}/>
    </Svg>
  </View>;
}

export function HeroHeader({ title, eyebrow, subtitle, rawSubtitle, image, imageLabel, onBack, actions, artwork }: {
  artwork?: ReactNode;
  title: string; eyebrow?: string; subtitle?: string; rawSubtitle?: boolean; image?: ImageSourcePropType; imageLabel?: string; onBack: () => void; actions?: ReactNode;
}) {
  const {width}=useWindowDimensions();
  const compact=width<820;
  const fitTitle=compact&&(title.length>21||(/[\u3400-\u9fff]/.test(title)&&title.length>(width<370?7:9)));
  return <View style={[product.hero, eyebrow?{minHeight:compact?228:304}:{height:image||artwork?(compact?213:298):184}]}>
    {artwork}
    {image && <Image source={image} accessibilityLabel={imageLabel} accessible={!!imageLabel}
      style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />}
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={eyebrow?'.16':'.32'} stopColor="#0F172A" stopOpacity={0} />
          <Stop offset=".63" stopColor={eyebrow?'#08131D':'#0F172A'} stopOpacity={eyebrow?.56:.42}/>
          <Stop offset="1" stopColor="#0F172A" stopOpacity={.92} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#hero-fade)" />
      </Svg>
    </View>
    <View style={product.heroActions}>
      <IconButton name="back" label="Back" round onPress={onBack} />
      <View style={common.row}>{actions}</View>
    </View>
    <View style={product.heroText} pointerEvents="none">
      {!!eyebrow&&<T raw kind="label" style={{color:'#fff',fontSize:14,lineHeight:20}}>{eyebrow}</T>}
      <T kind="title" style={{ color: palette.paper, ...(fitTitle?{fontSize:25,lineHeight:29,letterSpacing:-.45}:{}) }}>{title}</T>
      {!!subtitle && <T raw={rawSubtitle} style={{ color: palette.paper,...(eyebrow?{fontSize:15,lineHeight:21,fontWeight:'500' as const}:{}) }}>{subtitle}</T>}
    </View>
  </View>;
}

export function KeyFactsBar({ facts }: { facts: readonly { label: string; value: string; icon: IconName }[] }) {
  return <View style={[product.group, { flexDirection: 'row' }]}>
    {facts.map(({ label, value, icon }, index) => <View key={label} style={[product.fact, index > 0 && { borderLeftWidth: 1, borderColor: palette.separator }]}>
      <Icon name={icon} size={17} /><T kind="label">{label}</T><T kind="small" style={{ color: palette.ink }}>{value}</T>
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
  return <View style={product.bottomBar}><Button icon={icon} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }} onPress={onPress}>{label}</Button></View>;
}

export function ActionSheet({ title, actions, onClose }: {
  title: string; actions: readonly { label: string; icon?: IconName; onPress: () => void }[]; onClose: () => void;
}) {
  return <Sheet title={title} onClose={onClose} compact><GroupedList>
    {actions.map(action => <ListRow key={action.label} title={action.label} icon={action.icon}
      onPress={() => { onClose(); action.onPress(); }} />)}
  </GroupedList></Sheet>;
}

export function ExpandableText({ children }: { children: string }) {
  const t = useTranslate();
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  return <View style={{ gap: spacing.xs }}>
    <Text style={textStyles.body} numberOfLines={expanded ? undefined : 3} onLayout={event => {
      if (Platform.OS === 'web' && !expanded && 'target' in event.nativeEvent) {
        const node = event.nativeEvent.target;
        if (node instanceof HTMLElement) setLong(node.scrollHeight > node.clientHeight + 1);
      }
    }}>{t(children)}</Text>
    {Platform.OS !== 'web' && <Text aria-hidden pointerEvents="none" style={[textStyles.body, product.measure]}
      onTextLayout={event => setLong(event.nativeEvent.lines.length > 3)}>{t(children)}</Text>}
    {(long || expanded) && <Pressable accessibilityRole="button" aria-expanded={expanded} onPress={() => setExpanded(!expanded)} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
      <T kind="label">{expanded ? 'Show less' : 'Show more'}</T>
    </Pressable>}
  </View>;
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
  track: { backgroundColor: '#E6EAF1', borderRadius: 24, flexDirection: 'row', padding: 4 },
  segment: { borderRadius: 19, minHeight: 39, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  activeSegment: { backgroundColor: palette.paper, boxShadow: '0 1px 3px rgba(15,32,60,.14)' },
  group: { backgroundColor: palette.paper, borderRadius: radius.group, ...depth.card, overflow: 'hidden' },
  separator: { borderTopWidth: 1, borderColor: palette.separator },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, minHeight: 56 },
  tag: { backgroundColor: palette.pale, paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: 8, color: palette.soft },
  hero: { backgroundColor: palette.forest, borderRadius: radius.card, overflow: 'hidden', justifyContent: 'space-between' },
  heroActions: { padding: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroText: { padding: spacing.sm, gap: 4 },
  fact: { flex: 1, padding: spacing.xs, gap: 4, alignItems: 'flex-start', justifyContent: 'center' },
  callout: { flexDirection: 'row', borderRadius: radius.group, gap: spacing.xs, padding: spacing.sm },
  bottomBar: { backgroundColor: palette.paper, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderColor: palette.line },
  measure: { position: 'absolute', opacity: 0, left: 0, right: 0 },
  empty: { alignItems: 'center', padding: spacing.lg, gap: spacing.xs },
});

export const common = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9 },
  stack: { gap: 12 }, section: { gap: 20 },
  input: { color: palette.ink, minHeight: 44, fontSize: 15, paddingHorizontal: 12, borderWidth: 1, borderColor: palette.line, borderRadius: 10, backgroundColor: palette.paper },
  rule: { borderBottomColor: palette.line, borderBottomWidth: 1 },
  badge: { backgroundColor: palette.tint, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  iconTile: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.pale },
});
const styles = StyleSheet.create({
  panel: { ...depth.card, backgroundColor: palette.paper, borderRadius: radius.card, padding: spacing.sm, gap: spacing.sm },
  button: { flexDirection: 'row', minHeight: 44, maxWidth: '100%', paddingVertical: 6, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 15, borderRadius: 22, alignSelf: 'flex-start' },
  primary: { backgroundColor: palette.green,boxShadow:'0 2px 5px rgba(0,79,188,.11)' },
  outline: { borderColor: palette.line, borderWidth: 1, backgroundColor: palette.paper },
  soft: { backgroundColor: palette.tint },
  plain: { paddingHorizontal: 0, minHeight: 44 },
  chip: { minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 22, borderColor: palette.line, backgroundColor: palette.paper },
  iconButton: { width: 44, height: 44, borderColor: palette.line, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.paper },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: palette.scrim },
  sheet: { ...depth.float, width: '100%', maxWidth: 645, maxHeight: '91%', backgroundColor: palette.canvas, borderRadius: 26, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: palette.line, paddingVertical: 12, paddingHorizontal: 18 },
  sheetBody: { gap: 15, padding: 17, paddingBottom: 24 },
});
