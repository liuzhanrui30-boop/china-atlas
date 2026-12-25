const {config:host} = require('./src/hosting');
const {appLinks} = require('./deploy/app-links.cjs');

module.exports = ({ config }) => {
  const {platforms} = appLinks(host.web);
  for (const [name, links] of Object.entries(platforms))
    config = {...config, [name]:{...config[name], ...links}};
  const pagesBase = process.env.EXPO_PUBLIC_PAGES_BASE;
  if (!pagesBase) return config;
  if (!/^\/[a-zA-Z0-9._-]+$/.test(pagesBase)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
  return { ...config, experiments: { ...config.experiments, baseUrl: pagesBase } };
};
