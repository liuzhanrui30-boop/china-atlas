const {config:host} = require('./src/hosting');
const {appLinks} = require('./deploy/app-links.cjs');

module.exports = ({ config }) => {
  // Metro only inlines public variables. Keep the same owner inputs as the
  // public notices and expose only the two published contact fields.
  process.env.EXPO_PUBLIC_OPERATOR_NAME = process.env.ATLAS_OPERATOR_NAME?.trim() || '';
  process.env.EXPO_PUBLIC_OPERATOR_ADDRESS = process.env.ATLAS_OPERATOR_ADDRESS?.trim() || '';
  const {platforms} = appLinks(host.web);
  for (const [name, links] of Object.entries(platforms))
    config = {...config, [name]:{...config[name], ...links}};
  const pagesBase = process.env.EXPO_PUBLIC_PAGES_BASE;
  if (!pagesBase) return config;
  if (!/^\/[a-zA-Z0-9._-]+$/.test(pagesBase)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
  return { ...config, experiments: { ...config.experiments, baseUrl: pagesBase } };
};
