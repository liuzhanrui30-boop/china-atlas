import {useEffect, useState, type ComponentProps} from 'react';
import {chunk} from './chunks';
import type {CityId, Place} from './catalogTypes';
import {HeroHeader, Skeleton, Button} from './ui';
import {useLanguage} from './language';

// CityPage, PlacePage and TravelKit are preloaded at idle. Only a mounted
// guide, the expanded credits or an explicit photo pack needs the gallery.
const cities = new Set<CityId>(['beijing', 'shanghai', 'xian', 'chengdu', 'chongqing', 'guilin',
  'hongkong', 'hangzhou', 'suzhou', 'zhangjiajie', 'lijiang', 'guangzhou']);
export const hasGallery = (city?: CityId) => !!city && cities.has(city);
type Gallery = typeof import('./GuideGallery');
let loaded: Gallery | undefined, pending: Promise<Gallery> | undefined;
export function loadGallery() {
  return pending ??= chunk(() => import('./GuideGallery')).then(file => loaded = file).catch(error => {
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

export function GuideHeader(props: GuideHeaderProps) {
  const enabled = hasGallery(props.city);
  const {gallery} = useGallery(enabled);
  if (!enabled || gallery === null) return <HeroHeader {...props}/>;
  // Keep back, save and share usable while the optional chunk arrives. Avoid
  // fetching the old cover just to replace it a moment later.
  if (!gallery) return <HeroHeader {...props} image={undefined} artwork={<Skeleton height={340}/>}/>;
  return <gallery.GalleryHeader key={props.place?.id ?? props.city} {...props}/>;
}

export function GuideCredits({openUrl}: Pick<GuideHeaderProps, 'openUrl'>) {
  const zh = useLanguage() === 'zh';
  const {gallery, retry} = useGallery(true);
  if (gallery === null) return <Button icon="reload" mode="plain" onPress={retry}>
    {zh ? '重新加载照片来源' : 'Retry photo credits'}
  </Button>;
  return gallery ? <gallery.GalleryCredits openUrl={openUrl}/> : <Skeleton height={44}/>;
}
