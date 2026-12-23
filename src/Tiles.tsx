import {Pressable, View} from 'react-native';
import {depth, Icon, palette, radius, size, spacing, T, type IconName} from './ui';

export type Tile = {icon: IconName; title: string; value?: string; label?: string; warning?: boolean; onPress: () => void};
/** Two or three shortcuts of equal width, each with an icon, a name and an optional current value. */
export function Tiles({items}: {items: Tile[]}) {
  return <View style={{flexDirection: 'row', gap: spacing.sm}}>
    {items.map(({icon, title, value, label, warning, onPress}) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress}
      style={({pressed}) => [depth.card, {flex: 1, minWidth: 0, minHeight: 92, padding: spacing.sm, gap: spacing.xs, justifyContent: 'space-between', borderRadius: radius.card,
        backgroundColor: pressed ? palette.tint : palette.paper}]}>
      <Icon name={icon} size={22} color={warning ? palette.warning : palette.accent}/>
      <View>
        <T raw kind="label" numberOfLines={2} style={{color: palette.ink, fontSize: size.note, lineHeight: 19}}>{title}</T>
        {!!value && <T raw kind="small" numberOfLines={2} style={warning ? {color: palette.warning} : undefined}>{value}</T>}
      </View>
    </Pressable>)}
  </View>;
}
