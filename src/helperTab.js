// Shared by Expo config, the exported first screen and all three clients.
// The previous release had a closed default. Keep its hints only for that
// setting, and scope new hints to the setting that received the answer.
function helperBuild(setting = 'closed') {
  if (setting !== 'closed' && setting !== 'open')
    throw Error('EXPO_PUBLIC_ATLAS_HELPER must be open or closed.');
  const prefix = setting === 'open' ? 'open:' : '';
  return {setting, helper: prefix + 'helper', translate: prefix + 'translate'};
}
module.exports = {helperBuild};
