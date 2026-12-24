// Shared by Metro (including native), the static exporters and both server builds.
const addresses = require('./publicConfig.json');

function hostingFor(target = 'sites', source = addresses) {
  if (!['sites', 'staging', 'production'].includes(target)) throw Error('Unknown Atlas hosting target.');
  const {web, cloud, allowedOrigins} = target === 'sites' ? source : source[target];
  if (!cloud.startsWith('https://') || new URL(cloud).origin !== cloud || !web.startsWith('https://'))
    throw Error('Set Atlas web and service addresses to HTTPS.');
  return {
    target, web, cloud, oldWeb: source.web, oldCloud: source.cloud,
    support: web + '/support/', privacy: web + '/privacy/',
    allowedOrigins: [...new Set([new URL(source.web).origin, new URL(web).origin, ...allowedOrigins])],
  };
}

const config = hostingFor(process.env.EXPO_PUBLIC_ATLAS_HOST);
function allowedOrigin(origin,url,env) {
  if(origin===null||origin===url.origin)return true;
  if(!origin||!origin.startsWith('https://'))return false;
  try{if(new URL(origin).origin!==origin)return false}catch{return false}
  const extra=env.ATLAS_ALLOWED_ORIGINS;
  return config.allowedOrigins.includes(origin)||
    (typeof extra==='string'&&extra.split(',').some(item=>item.trim()===origin));
}
module.exports = {config, hostingFor, allowedOrigin};
