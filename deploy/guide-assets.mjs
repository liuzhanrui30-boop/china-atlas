// Pages precaches the ordinary screen chunks and offline-photos.json.
// The gallery carries its own index, loaded only on a guide or by request.
export function guideAssets(root, scripts, photos) {
  const core = [], optional = [];
  for (const name of scripts) {
    if (!name.endsWith('.js')) continue;
    const list = /^GuideGallery-[\da-f]+\.js$/i.test(name) ? optional : core;
    list.push(root + '_expo/static/js/web/' + name);
  }
  if (optional.length !== 1) throw Error('Expected a separate on-demand guide gallery');
  const shellPhotos = photos.filter(item => !item.path.startsWith(root + 'assets/assets/guides/'));
  if (photos.length - shellPhotos.length !== 81) throw Error('Missing guide gallery photographs');
  return {core, optional, shellPhotos};
}
