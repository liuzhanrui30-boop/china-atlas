import {useEffect, useState, type ComponentProps} from 'react';
import {StyleSheet, View} from 'react-native';
import {chunk} from './chunks';
import {photographedOutings} from './guideCovers';
import {cityIds, type CityId, type Place} from './catalogTypes';
import {HeroHeader, Skeleton, Button, palette} from './ui';
import {useLanguage} from './language';

// Only a mounted guide, expanded credits or an explicit photo pack needs the gallery.
export const hasGallery = (city?: CityId) => !!city && cityIds.includes(city);
type Gallery = typeof import('./GuideGallery');
let loaded: Gallery | undefined, pending: Promise<Gallery> | undefined;
export function loadGallery() {
  return pending ??= chunk(() => import('./GuideGallery'), 'city').then(file => loaded = file).catch(error => {
    pending = undefined;
    throw error;
  });
}

function useGallery(enabled: boolean) {
  const [gallery, set] = useState<Gallery | null | undefined>(loaded);
  useEffect(() => {
    if (!enabled || gallery !== undefined) return;
    let active = true;
    loadGallery().then(file => { if (active) set(file); }, () => { if (active) set(null); });
    return () => { active = false; };
  }, [enabled, gallery]);
  return {gallery, retry: () => set(undefined)};
}

export type GuideHeaderProps = ComponentProps<typeof HeroHeader> & {
  city?: CityId; place?: Place; openUrl: (url: string) => void;
};

const hasCover = (place?: Place) => !place?.outing || photographedOutings.has(place.id);

export function GuideHeader({children, ...rest}: GuideHeaderProps & {children: React.ReactNode}) {
  // Keep the same tall frame and title protection while loading and on failure.
  const props = {...rest, illustrated: !!rest.place?.outing};
  const enabled = hasCover(props.place) && hasGallery(props.city);
  const {gallery} = useGallery(enabled);
  // Keep back, save and share usable while the optional metadata arrives.
  // Mount the rows below the header with the caption, before the JPEG loads,
  // so a wrapped caption cannot push an already visible action down the page.
  if (enabled && gallery === undefined) return <>
    <HeroHeader {...props} image={undefined} artwork={<View testID="pending-guide-photo"
      style={[StyleSheet.absoluteFill, {backgroundColor: palette.photoLoading}]}/>}/>
    <Skeleton height={44}/>
    <Skeleton height={90}/>
  </>;
  return <>
    {enabled && gallery ? <gallery.GalleryHeader key={props.place?.id ?? props.city} {...props}/> : <HeroHeader {...props}/>}
    {children}
  </>;
}

export function SightCredit({place, openUrl, children}: {
  place: Place; openUrl: GuideHeaderProps['openUrl']; children: React.ReactNode;
}) {
  const enabled = hasCover(place);
  const {gallery} = useGallery(enabled);
  if (!enabled) return children;
  if (gallery === undefined) return <Skeleton height={44}/>;
  return gallery ? <gallery.SightCredit place={place} openUrl={openUrl}>{children}</gallery.SightCredit> : children;
}

export function GuideCredits({openUrl}: Pick<GuideHeaderProps, 'openUrl'>) {
  const zh = useLanguage() === 'zh';
  const {gallery, retry} = useGallery(true);
  if (gallery === null) return <Button icon="reload" mode="plain" onPress={retry}>
    {zh ? '重新加载照片来源' : 'Retry photo credits'}
  </Button>;
  return gallery ? <gallery.GalleryCredits openUrl={openUrl}/> : <Skeleton height={44}/>;
}
