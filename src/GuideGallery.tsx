import {sightTitle} from './sightTitle';
import {useState} from 'react';
import {Image, Platform, Pressable, StyleSheet, View} from 'react-native';
import {cities, type CityId, type Place} from './catalog';
import type {GuideHeaderProps} from './GuideHeader';
import {guidePhotos, type GuidePhoto} from './guidePhotoAssets';
import {imageSource, type PhotoSource} from './imageSource';
import {useLanguage, useTranslate} from './language';
import {galleryFor, photoFrame} from './galleryModel';
import {originalFirst} from './guideCovers';
import {sightAttribution, sightPhoto} from './sightPhotos';
import {tokens} from './themeTokens';
import {Button, common, HeroHeader, Icon, IconButton, palette, radius, Sheet, spacing, T} from './ui';
export {galleryAssets, galleryFor, themePhoto} from './galleryModel';

type Credit = Pick<GuidePhoto, 'author' | 'license' | 'terms' | 'original' | 'creditEn' | 'creditZh'>;
type Open = Pick<GuideHeaderProps, 'openUrl'>;
const captionOf = (photo: GuidePhoto, zh: boolean) => zh ? photo.captionZh : photo.captionEn;
const mat = tokens.canvas[1];

function Changes() {
  const zh = useLanguage() === 'zh';
  return <T raw kind="small">{zh ? '照片已调整尺寸，部分画面会按屏幕比例裁剪。' :
    'Photos have been resized and may be cropped to fit the screen.'}</T>;
}

function CreditLines({credit, caption, openUrl}: Open & {credit: Credit; caption: string}) {
  const zh = useLanguage() === 'zh';
  const license = zh && credit.license === 'Public domain' ? '公有领域' : credit.license;
  const links = [[zh ? '查看原作' : 'View original', credit.original], [license, credit.terms]] as const;
  return <View style={{gap: spacing.hair}}>
    <T raw kind="card">{caption}</T>
    <T raw selectable kind="small">{(zh ? credit.creditZh : credit.creditEn) ?? credit.author}</T>
    <View style={common.wrap}>
      {links.map(([label, url]) =>
        <Pressable key={label} accessibilityRole="link" accessibilityLabel={label + ' · ' + caption}
          {...(Platform.OS === 'web' ? {href: url, hrefAttrs: {target: '_blank', rel: 'noopener noreferrer'}} :
            {onPress: () => openUrl(url)})}
          style={[common.row, {minWidth: 44, minHeight: 44, maxWidth: '100%', gap: spacing.hair}]}>
          <T raw kind="label" style={{flexShrink: 1}}>{label}</T><Icon name="external" size={16}/>
        </Pressable>)}
    </View>
  </View>;
}

// Match the Visit section to the cover, including sights that used to have only a drawing.
export function SightCredit({place, openUrl, children}: Open & {place: Place; children: React.ReactNode}) {
  const zh = useLanguage() === 'zh';
  const photo = !originalFirst.has(place.id) && galleryFor(place.city, place.id)[0];
  return photo ? <CreditLines credit={photo} caption={captionOf(photo, zh)} openUrl={openUrl}/> : children;
}

export function GalleryCredits({openUrl}: Open) {
  const zh = useLanguage() === 'zh';
  return <View testID="guide-credits" style={common.stack}>
    <T raw kind="heading">{zh ? '城市与景点照片' : 'City and sight photos'}</T>
    <Changes/>
    {guidePhotos.map((photo, i) => <View key={photo.id} testID={'credit-' + photo.id} style={{gap: spacing.xs}}>
      {guidePhotos[i - 1]?.city !== photo.city && <T kind="heading">{cities[photo.city as CityId].name}</T>}
      <CreditLines credit={photo} caption={captionOf(photo, zh)} openUrl={openUrl}/>
    </View>)}
  </View>;
}

function Cover({id, photo, caption, source, open, fail}: {
  id: string; photo?: GuidePhoto; caption: string; source: PhotoSource; open: () => void; fail: () => void;
}) {
  const [box, setBox] = useState({width: 0, height: 0});
  const frame = photo && box.width && box.height ? photoFrame(photo, box.width, box.height) : undefined;
  const src = imageSource(source);
  return <Pressable testID={'guide-photo-' + id} accessibilityRole="button" accessibilityLabel={caption}
    style={[StyleSheet.absoluteFill, {overflow: 'hidden', backgroundColor: palette.photoLoading}]} onPress={open}
    onLayout={({nativeEvent: {layout}}) => setBox({width: layout.width, height: layout.height})}>
    {/* Start the web request before the layout callback. Reveal only the measured crop. */}
    {Platform.OS === 'web' && typeof src !== 'number' ?
      <View style={frame ? {position: 'absolute', ...frame} : StyleSheet.absoluteFill}>
        <img key={id} alt={caption} src={src.uri} fetchPriority="high" draggable={false} onError={fail}
          style={{width: '100%', height: '100%', objectFit: 'cover', visibility: photo && !frame ? 'hidden' : 'visible'}}/>
      </View> :
      (!photo || frame) && <Image key={id} source={src} accessible accessibilityLabel={caption} onError={fail}
        resizeMode="cover" fadeDuration={0} style={frame ? {position: 'absolute', ...frame} : {width: '100%', height: '100%'}}/>}
  </Pressable>;
}

export function GalleryHeader({city, place, openUrl, ...header}: GuideHeaderProps) {
  const zh = useLanguage() === 'zh', t = useTranslate();
  const [index, select] = useState(0), [open, show] = useState(false);
  const [failed, setFailed] = useState<string>();
  const photos = city ? galleryFor(city, place?.id) : [];
  if (!photos.length) return <HeroHeader {...header}/>;

  // Keep the original sight photograph in the rotation.
  const previous = place && sightAttribution(place);
  const count = photos.length + (previous ? 1 : 0);
  const photo = photos[index - (previous && originalFirst.has(place.id) ? 1 : 0)];
  const current = photo ? {credit: photo, id: photo.id, source: photo.image(), caption: captionOf(photo, zh)}
    : place && previous && {credit: previous, id: place.id, source: sightPhoto(place), caption: t(sightTitle(place.name))};
  if (!current?.source) return <HeroHeader {...header}/>;
  const {credit, id, source, caption} = current;
  const fail = () => setFailed(id);
  const retry = failed === id && <Button mode="soft" icon="reload" style={{alignSelf: 'center'}}
    onPress={() => setFailed(undefined)}>Retry photo</Button>;
  if (retry && place?.outing) return <><HeroHeader {...header}/>{retry}</>;
  const title = zh ? '照片来源' : 'Photo credits';
  const controls = <>
    <IconButton tone="bare" name="back" label={zh ? '上一张照片' : 'Previous photo'}
      onPress={() => select(i => (i + count - 1) % count)}/>
    <IconButton tone="bare" name="chevron" label={zh ? '下一张照片' : 'Next photo'}
      onPress={() => select(i => (i + 1) % count)}/>
  </>;
  const position = <T raw kind="small" numberOfLines={1} style={{flexShrink: 0}}>{index + 1} / {count}</T>;
  return <>
    <HeroHeader {...header} image={undefined} artwork={retry
      ? <View style={[StyleSheet.absoluteFill, {justifyContent: 'center'}]}>{retry}</View>
      : <Cover {...{id, photo, caption, source, fail}} open={() => show(true)}/>
    }/>
    <View testID="guide-caption" style={[common.row, {gap: spacing.sm, flexWrap: 'wrap'}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={title + ' · ' + caption} onPress={() => show(true)}
        style={[common.row, {minWidth: 44, minHeight: 44, flexGrow: 1, flexBasis: 140, gap: spacing.xs}]}>
        <Icon name="photo" size={18}/><T raw kind="label" style={{flex: 1, minWidth: 0}}>{caption}</T>
      </Pressable>
      {count > 1 && <View style={[common.row, {gap: 0, flexShrink: 0, marginLeft: 'auto'}]}>{position}{controls}</View>}
    </View>
    {open && <Sheet title={title} onClose={() => show(false)}>
      <View testID="guide-credit" style={common.stack}>
        {retry || <Image key={id} accessible accessibilityLabel={caption} source={imageSource(source)} onError={fail}
          resizeMode="contain" fadeDuration={0} style={{width: '100%', height: 230, borderRadius: radius.image, backgroundColor: mat}}/>}
        {count > 1 && <View style={[common.row, {justifyContent: 'space-between'}]}>{position}<View style={common.row}>{controls}</View></View>}
        <CreditLines {...{credit, caption, openUrl}}/>
        <Changes/>
      </View>
    </Sheet>}
  </>;
}
