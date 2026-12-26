// The HTML and social cards are public. A shared plan stays in the fragment
// until the visitor chooses to open it in the app.
(() => {
  const cover = document.getElementById('sight-photo');
  if (cover) {
    const draw = () => {
      cover.alt = cover.dataset.label;
      cover.removeAttribute('style');
      cover.src = cover.dataset.fallback;
    };
    if (!cover.complete) cover.addEventListener('error', draw, {once:true});
    else if (!cover.naturalWidth) draw();
  }
  const language = document.getElementById('language');
  const action = document.getElementById('action');
  const shared = document.getElementById('shared');
  const campaigns = new URLSearchParams(location.search).getAll('campaign');
  const name = campaigns[0];
  if (campaigns.length === 1 && /^[a-zA-Z0-9-]+$/.test(name)) {
    for (const link of [language, ...document.querySelectorAll('a[data-guide]')]) {
      const next = new URL(link.href);
      next.searchParams.set('campaign', name);
      link.href = next.href;
    }
    if (action.dataset.play) {
      const play = new URL(action.href);
      play.searchParams.set('referrer', new URLSearchParams({
        utm_source:'china-atlas', utm_medium:'social', utm_campaign:name,
      }).toString());
      action.href = play.href;
    }
  }
  if (!shared) return;
  function hasTrip() {
    const hash = location.hash;
    return shared.dataset.region
      ? hash.startsWith('#journey=1.' + shared.dataset.region + '.') && hash.length <= 96
      : hash.startsWith('#trip=') && hash.length <= 9000;
  }
  function showAction() {
    shared.hidden = !hasTrip();
    action.hidden = !shared.hidden && !action.dataset.play;
  }
  // Never put the fragment in HTML, a referrer, a store URL or a campaign.
  for (const link of [language, shared]) link.addEventListener('click', event => {
    if (!hasTrip()) return;
    event.preventDefault();
    location.assign(link.href + location.hash);
  });
  showAction();
  window.addEventListener('hashchange', showAction);
})();
