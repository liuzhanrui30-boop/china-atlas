const {helperBuild} = require('./src/helperTab');
const {config:host} = require('./src/hosting');
const {appLinks} = require('./deploy/app-links.cjs');

module.exports = ({ config }) => {
  helperBuild(process.env.EXPO_PUBLIC_ATLAS_HELPER);
  // Metro only inlines public variables. Keep the same owner inputs as the
  // public notices and expose only the two published contact fields.
  process.env.EXPO_PUBLIC_OPERATOR_NAME = process.env.ATLAS_OPERATOR_NAME?.trim() || '';
  process.env.EXPO_PUBLIC_OPERATOR_ADDRESS = process.env.ATLAS_OPERATOR_ADDRESS?.trim() || '';
  const {platforms} = appLinks(host.web);
  for (const [name, links] of Object.entries(platforms))
    config = {...config, [name]:{...config[name], ...links}};
  // Public iOS OAuth audience. Do not reuse the browser or Android audience.
  const iosClient = process.env.ATLAS_GOOGLE_IOS_CLIENT_ID?.trim();
  if (iosClient) {
    const match = /^([a-z0-9-]+)\.apps\.googleusercontent\.com$/.exec(iosClient);
    if (!match) throw Error('Invalid Google iOS client ID.');
    const plist = config.ios.infoPlist ?? {};
    config = {...config, ios:{...config.ios, infoPlist:{...plist, AtlasGoogleClientID:iosClient,
      CFBundleURLTypes:[...(plist.CFBundleURLTypes ?? [{CFBundleURLSchemes:[config.ios.bundleIdentifier]}]),
        {CFBundleURLSchemes:['com.googleusercontent.apps.' + match[1]]}]}}};
  }
  const pagesBase = process.env.EXPO_PUBLIC_PAGES_BASE;
  if (!pagesBase) return config;
  if (!/^\/[a-zA-Z0-9._-]+$/.test(pagesBase)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
  return { ...config, experiments: { ...config.experiments, baseUrl: pagesBase } };
};
