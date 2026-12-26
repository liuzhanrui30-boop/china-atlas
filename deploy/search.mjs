import {firstScreen} from './home-screen.mjs';

// The plain first screen is shared by all targets. Only the production
// home changes the search directives. Deep links keep the private shell.
export const homeTitle='China Atlas: plan your China trip, map and itineraries';
const description='Explore China on a map, compare routes and plan each day. Save your itinerary and Chinese destination cards for offline use.';
const hidden='<meta name="robots" content="noindex,nofollow">';

export function homePage(shell,host,cover,media,root=new URL(host.web+'/').pathname){
  const home=host.web+'/',base=new URL(home).pathname;
  const screen = firstScreen(root,media);
  const entry=shell.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
  if(!entry?.startsWith(root+'_expo/'))throw Error('Missing the Discover entry script.');
  // The hashed startup script keeps the HTML visible while SafeAreaProvider
  // measures its insets. React mounts in the adjacent, empty root.
  const page=shell.replace(/<noscript>\s*You need to enable JavaScript to run this app\.\s*<\/noscript>/,'')
    // After the policy and charset, before the theme and startup script.
    .replace('</title>', '</title><link rel="preload" as="image" fetchpriority="high" href="'+media.wall+'">'+
      '<link rel="preload" as="script" fetchpriority="high" href="'+entry+'">'+
      '<meta name="atlas-relief" content="'+media.relief+'">')
    .replace('<div id="root">','<div id="root"></div><div id="first-page">')
    .replace(/<div id="boot">[\s\S]*?(?=<p role="status" id="boot-status">)/,
      () => '<div id="boot" class="home">'+screen)
    .replace('<div class="meter"></div>','');
  if(!page.includes(screen)||!page.includes('id="first-page"'))throw Error('Missing Discover first screen.');
  if(host.target!=='production')return page;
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
  return page.replace(/<title>[^<]*<\/title>/i,'<title>'+homeTitle+'</title>')
    .replace(/<meta name="description" content="[^"]*">/g,'')
    .replace(hidden,head);
}

export function robots(productionWeb){
  // Crawlers need access to read noindex on the other pages.
  return 'User-agent: *\nAllow: /\nSitemap: '+productionWeb+'/sitemap.xml\n';
}
