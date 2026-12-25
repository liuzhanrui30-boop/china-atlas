// Only the public home gets these tags. The 404 and app route files use the
// unchanged private shell, including its offline boot and script hashes.
export const homeTitle='China Atlas: plan your China trip, map and itineraries';
const description='Explore China on a map, compare routes and plan each day. Save your itinerary and Chinese destination cards for offline use.';
const hidden='<meta name="robots" content="noindex,nofollow">';

export function homePage(shell,host,cover){
  if(host.target!=='production')return shell;
  const home=host.web+'/',base=new URL(home).pathname;
  if(!shell.includes(hidden)||!/<title>[^<]*<\/title>/i.test(shell)||!cover?.startsWith(base+'guides/photos/'))
    throw Error('Missing home page metadata or guide cover.');
  const head=`<meta name="robots" content="index,follow">
<link rel="canonical" href="${home}">
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="China Atlas">
<meta property="og:title" content="${homeTitle}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${home}">
<meta property="og:image" content="${new URL(cover,home).href}">`;
  const guides=`<noscript><style>#boot-status,#boot .meter{display:none}</style></noscript><nav aria-label="Travel guides">
<a href="${base}guides/" lang="en">China travel guides</a>
<a href="${base}guides/zh/" lang="zh-Hans">中国旅行攻略</a>
</nav>`;
  // These links are ordinary HTML inside #root. React replaces them on mount.
  const page=shell.replace(/<title>[^<]*<\/title>/i,'<title>'+homeTitle+'</title>')
    .replace(/<meta name="description" content="[^"]*">/g,'')
    .replace(hidden,head).replace('<div class="meter"></div>',match=>match+guides);
  if(!page.includes(guides))throw Error('Missing static guide links.');
  return page;
}

export function robots(productionWeb){
  // Crawlers need access to read noindex on the other pages.
  return 'User-agent: *\nAllow: /\nSitemap: '+productionWeb+'/sitemap.xml\n';
}
