module.exports = ({ config }) => {
  const pagesBase = process.env.EXPO_PUBLIC_PAGES_BASE;
  if (!pagesBase) return config;
  if (!/^\/[a-zA-Z0-9._-]+$/.test(pagesBase)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
  return { ...config, experiments: { ...config.experiments, baseUrl: pagesBase } };
};
