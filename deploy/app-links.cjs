const {mkdirSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {expo} = require('../app.json');
const settings = require('./play-links.json');

// Keep verification disabled until the owner supplies the public signing IDs.
// Limit both platforms to Atlas guide paths on the selected web host.
function appLinks(web, {androidSha256, appleTeamId} = settings) {
  const {hostname, pathname} = new URL(web);
  const pathsFor = base => ['city', 'route', 'journey'].map(kind => base + '/guides/' + kind + '/');
  const files = {}, platforms = {};
  if (androidSha256) {
    if (!/^(?:[a-f0-9]{2}:){31}[a-f0-9]{2}$/i.test(androidSha256))
      throw Error('Expected the Play app signing certificate SHA-256 fingerprint.');
    platforms.android = {intentFilters:[{
      action:'VIEW', autoVerify:true, category:['BROWSABLE','DEFAULT'],
      data:pathsFor(pathname).map(pathPrefix => ({scheme:'https', host:hostname, pathPrefix})),
    }]};
    files['assetlinks.json'] = [{
      relation:['delegate_permission/common.handle_all_urls'],
      target:{namespace:'android_app', package_name:expo.android.package,
        sha256_cert_fingerprints:[androidSha256.toUpperCase()]},
    }];
  }
  if (appleTeamId) {
    if (!/^[A-Z0-9]{10}$/.test(appleTeamId)) throw Error('Expected the Apple team ID.');
    const paths = pathsFor(pathname.replace(/\/+$/, ''));
    platforms.ios = {associatedDomains:['applinks:' + hostname]};
    files['apple-app-site-association'] = {applinks:{apps:[], details:[{
      appID:appleTeamId + '.' + expo.ios.bundleIdentifier, paths:paths.map(path => path + '*'),
    }]}};
  }
  return {files, platforms};
}

function writeAppLinks(output, web, options) {
  const {files} = appLinks(web, options);
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(join(output, '.well-known'), {recursive:true});
    writeFileSync(join(output, '.well-known', name), JSON.stringify(value) + '\n');
  }
}
module.exports = {appLinks, writeAppLinks};
