import {helperBuild} from '../src/helperTab.js';
import geography from '../assets/map.json' with {type:'json'};
import {cityPoint} from '../src/mapCities.ts';
import {national, phoneControls, routeBend, markerNames} from '../src/mapLayout.ts';
import {classicCities, templates} from '../src/homeRoutes.ts';
import {routeId} from '../src/routeLookup.ts';
import {toChinese} from '../src/language.ts';
import {cardShade, radius, size, tokens} from '../src/themeTokens.ts';

// The setting also applies with scripts disabled. Before paint only a
// confirmed, same-setting hint for the opposite word can override it.
export function helperStartup(value) {
  const build = helperBuild(value);
  const opposite = build.setting === 'open' ? 'closed' : 'open';
  const hint = opposite === 'open' ? build.helper : build.translate;
  return {
    attributes: `data-helper-build="${build.setting}" data-helper="${build.setting}"`,
    script: `if(localStorage.getItem('china-atlas:helper-tab-v1')==='${hint}')document.documentElement.dataset.helper='${opposite}';`,
  };
}

const escape = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const words = (en, zh=toChinese(en)) => `<span lang="en">${escape(en)}</span><span lang="zh-CN">${escape(zh)}</span>`;
const paths = {
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15 15l6 6',
  account:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15.5 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 19q7-10 14 0',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  plan:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h.1m4 0h.1m4 0h.1M8 17h.1m4 0h.1',
  visa:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  payments:'M20 9V6H5a2 2 0 0 1 0-4h13M3 4v15q0 2 2 2h15v-6M22 10h-5a3 3 0 0 0 0 6h5z',
  translate:'M3 5h12m-6-3v3m3 0Q11 13 3 17M5 9l6 6m1 6 5-12 5 12m-8-4h6',
  discover:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-2 6-6 2 2-6z',
  trips:'M3 7h18v14H3zM9 7V3h6v4M8 7v14m8-14v14',
  assistant:'M4 18a10 10 0 1 1 4 3l-6 1z',
  toolkit:'M3 6h18v15H3zM9 6V3h6v3M3 13h18M12 11v4',
};
const icon = (name, side=24) => `<svg aria-hidden="true" width="${side}" height="${side}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

// Keep the live map's projection, overscan, route and stops. Only thin the
// boundary paths of the non-interactive picture to keep the HTML small.
function mapPicture(relief) {
  const borders = Object.values(geography.regions).flatMap(region => region.split('Z').map(ring => {
    const points = [];
    for (const [,x,y] of ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) {
      const last = points.at(-1);
      if (!last || Math.hypot(x-last[0], y-last[1]) >= 5) points.push([Math.round(x),Math.round(y)]);
    }
    return points.length > 2 ? 'M' + points.join(' ') + 'Z' : '';
  })).join('');
  const stops = classicCities.map(cityPoint);
  const line = stops.map((point, i) => i ? 'Q'+routeBend(stops[i-1],point)+' '+point : 'M'+point).join('');
  return `<svg class="overview" viewBox="${national.join(' ')}" aria-hidden="true">
<image href="${relief}" x="-334" y="-228" width="1390" height="856" preserveAspectRatio="none"/>
<path d="${borders}" fill="none" stroke="var(--map-edge)" stroke-width="1.2"/>
<path d="${line}" fill="none" stroke="var(--glass-solid)" stroke-width="7" vector-effect="non-scaling-stroke"/>
<path d="${line}" fill="none" stroke="var(--accent-fill)" stroke-width="3.7" vector-effect="non-scaling-stroke"/>
${stops.map(([x,y],i) => `<g transform="translate(${x} ${y})"><circle r="13" fill="var(--accent-fill)" stroke="var(--paper)" stroke-width="2"/><text text-anchor="middle" y="5" font-size="${size.note}">${i+1}</text>
<foreignObject x="${i===1 ? -93 : -46}" y="${i===1 ? -12 : -42}" width="92" height="24"><div xmlns="http://www.w3.org/1999/xhtml">${words(markerNames[classicCities[i]])}</div></foreignObject></g>`).join('')}
</svg>`;
}

const styles = `
#boot.home:not(.delayed){background:var(--map-sea);color:var(--ink);text-align:left;overflow:hidden;z-index:10}
#boot.home:not(.delayed) #boot-status,#boot.home.delayed #overview{display:none}
#overview,#overview *{box-sizing:border-box}
#overview{position:absolute;inset:0 env(safe-area-inset-right) 0 env(safe-area-inset-left);--vh:100vh;--top:env(safe-area-inset-top);--tabs:calc(58px + env(safe-area-inset-bottom));--sheet-limit:calc(var(--vh) - var(--tabs) - var(--top) - 190px);--visible:min(clamp(300px,calc(var(--vh)*.5),440px),var(--sheet-limit));--panel:min(100%,640px);--width:min(420px,calc(100vw - 56px));--height:clamp(164px,calc(var(--visible) - 250px),184px);--lift:0 1px 3px var(--shade-near),0 12px 34px var(--shade-lift);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
@supports(height:100dvh){#overview{--vh:100dvh}}
@supports(height:round(nearest,1px,1px)){#overview{--visible:min(round(nearest,clamp(300px,calc(var(--vh)*.5),440px),1px),var(--sheet-limit))}}
#overview [lang=zh-CN],html[lang=zh-CN] #overview span[lang=en],#overview .wide{display:none}
html[lang=zh-CN] #overview span[lang=zh-CN]{display:inline}
#overview button,#overview a{background:none;display:flex;align-items:center;justify-content:center;width:auto;min-width:44px;min-height:44px;padding:0;border:0;border-radius:0;font:inherit;line-height:inherit;color:inherit;text-decoration:none;cursor:pointer}
#overview svg{flex:none}
#overview .map-window{position:absolute;inset:calc(var(--top) + 68px) 0 calc(var(--tabs) + var(--visible) - ${phoneControls.sheetInset}px)}
#overview .overview{display:block;width:100%;height:100%;overflow:visible;font-weight:600}
#overview .overview div{font-size:${size.body}px;color:var(--map-ink);text-align:center;text-shadow:0 1px 3px var(--map-halo)}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]) #overview image{filter:invert(1) hue-rotate(180deg) saturate(.8) brightness(.95) contrast(.92)}}
:root[data-theme=dark] #overview image{filter:invert(1) hue-rotate(180deg) saturate(.8) brightness(.95) contrast(.92)}
#overview .overview text{fill:${tokens.paper[0]}}
#overview .source{position:absolute;bottom:14px;right:12px;font-size:${size.tiny}px;line-height:14px;color:var(--map-ink);opacity:.75}
#overview .sheet{position:absolute;top:calc(100% - var(--tabs) - var(--visible));left:50%;transform:translateX(-50%);width:var(--panel);border-radius:${radius.card}px;background:var(--canvas);box-shadow:var(--lift);padding-top:24px;min-height:100%}
#overview .grip{position:absolute;top:10px;left:calc(50% - 19px);width:38px;height:5px;border-radius:${radius.round}px;background:var(--control);opacity:.6}
#overview .regions,#overview .search{position:absolute;border:1px solid var(--glass-line);border-radius:${radius.round}px;background:var(--glass-solid);box-shadow:var(--lift);display:flex;align-items:center;gap:8px}
#overview .regions{top:-${phoneControls.lift}px;left:12px;height:${phoneControls.button}px;padding:0 16px;font-size:${size.note}px;font-weight:600}
#overview .search{top:calc(var(--top) + 8px);left:12px;right:12px;max-width:640px;height:54px;padding:0 4px 0 16px;gap:12px;color:var(--muted)}
#overview .search input{flex:1;min-width:0;min-height:44px;border:none;padding:0;background:none;font:inherit;font-size:${size.body}px;letter-spacing:-.08px;color:var(--ink)}
#overview .search input::placeholder{color:var(--muted);opacity:1}
html[lang=zh-CN] #overview input[placeholder="Search China"]::placeholder{color:transparent}
#overview .search button{color:var(--accent)}
#overview h1,#overview h2,#overview .title{font-size:${size.heading}px;font-weight:700;line-height:28px;letter-spacing:-.45px;margin:0}
#overview h1{padding:0 20px}
#overview .starts{display:flex;margin:16px;padding:4px;border-radius:${radius.card}px;background:var(--paper);box-shadow:0 1px 2px var(--shade-near),0 8px 28px var(--shade-far)}
#overview .starts button{flex:1;min-height:72px;flex-direction:column;gap:8px;font-size:${size.small}px;font-weight:500;line-height:18px}
#overview .starts svg,#overview .more a{color:var(--accent)}
#overview .more{padding:0 20px;display:flex;align-items:center;justify-content:space-between;min-height:44px;margin-bottom:8px}
#overview .more a{font-weight:600}
#overview .cards{display:flex;gap:12px;padding:0 16px;overflow-x:auto;scrollbar-width:none}
#overview article{flex:none;position:relative;overflow:hidden;width:var(--width);height:var(--height);border-radius:${radius.card}px;background:var(--photo-loading);color:${tokens.paper[0]}}
#overview article img{position:absolute;inset:0;width:100%;height:100%;border-radius:0;margin:0;object-fit:cover;box-shadow:none}
#overview article a{background:${cardShade(true)};position:absolute;inset:0;flex-direction:column;align-items:stretch;justify-content:flex-end;padding:16px;gap:4px}
#overview article .title{padding-right:12px}
#overview article .note{min-height:32px;padding:6px 80px 0 0;font-size:${size.small}px;line-height:19px;font-weight:500}
#overview article button{position:absolute;right:12px;bottom:8px;min-width:68px;font-weight:600;font-size:${size.note}px;color:var(--accent-fill)}
#overview article button span{padding:0 16px;line-height:34px;min-width:68px;border-radius:${radius.round}px;background:${tokens.paper[0]}}
#overview .tabs,#overview nav{position:absolute;bottom:0;width:100%;height:var(--tabs);padding:0 8px env(safe-area-inset-bottom);background:var(--glass-solid);border-top:1px solid var(--hairline);display:flex;justify-content:center}
#overview .tabs button{flex:1;max-width:156px;flex-direction:column;gap:2px;padding-top:4px;font-size:${size.tiny}px;line-height:15px;font-weight:600;color:var(--muted)}
#overview .tab-translate,html[data-helper=open] #overview .tab-helper{display:contents}
#overview .tab-helper,html[data-helper=open] #overview .tab-translate{display:none}
#overview .tabs button:first-of-type,#overview nav a{color:var(--accent)}
#overview nav{gap:20px;display:none}
@media(min-width:945px),(min-width:600px) and (max-height:519.98px){
  #overview{--edge:8px;--panel:clamp(300px,42vw,420px);--width:calc(var(--panel) - 32px);--height:clamp(164px,calc(var(--visible) - 250px),200px)}
  #overview .sheet{top:calc(var(--top) + var(--edge));left:var(--edge);bottom:calc(var(--tabs) + var(--edge));transform:none;min-height:0;padding-top:82px;overflow:auto;background:var(--glass-solid);border:1px solid var(--glass-line)}
  #overview .map-window{inset:calc(var(--top) + var(--edge) + 8px) 0 calc(var(--tabs) + var(--edge) + 8px) calc(var(--panel) + var(--edge) + 8px)}
  #overview .grip,#overview .regions{display:none}
  #overview .search{top:calc(var(--top) + var(--edge) + 13px);left:calc(var(--edge) + 13px);width:calc(var(--panel) - 26px)}
}
@media(min-width:945px){
  #overview{--top:68px;--tabs:0px;--edge:16px;--panel:clamp(360px,30vw,420px)}
  #overview .sheet{padding-top:86px}
  #overview .search{top:101px;left:33px;width:calc(var(--panel) - 34px)}
  #overview .search button{display:none}
  #overview .tabs{height:68px;top:0;padding:0 24px;align-items:center;background:var(--bar);border-top:0;border-bottom:1px solid var(--hairline)}
  #overview .tabs button{flex:none;flex-direction:row;gap:8px;padding:0 16px;font-size:${size.note}px;line-height:18px}
  #overview .tabs button[data-start=assistant]{width:128px;padding:0 8px}
  #overview .tabs svg{width:18px;height:18px}
  /* Match TopBar's mark and gap on the left, three 44px controls and two 8px gaps on the right. */
  #overview .wide{display:block;flex:none;padding-left:46px;margin-right:auto;font-size:${size.lead}px;font-weight:700;letter-spacing:-.6px}
  #overview .tabs::after{content:"";flex:none;width:148px;margin-left:auto}
}
`;

// The heading, four shortcuts, rail and tab bar occupy the same boxes as Explore and Shell.
export function firstScreen(root, {wall, canal, relief, credit}) {
  const guide = root+'guides/';
  const shortcuts = [['plan','Plan a trip','规划行程'],['visa','Visa & entry','签证入境'],['payments','Pay & SIM','支付和网络'],['translate','Translate','翻译']];
  const tabs = [['discover','Discover'],['trips','Trips'],['assistant','Translate'],['toolkit','Toolkit']];
  const cards = templates.slice(0,2).map((route,i) => `<article>
<img data-home-cover src="${i ? canal : wall}" alt="" ${i
    ? `width="400" height="178" fetchpriority="low" data-en="${escape(credit.captionEn)}" data-zh="${escape(credit.captionZh)}" data-focus="${credit.focus}" style="object-position:${credit.focus.join('% ')}%"`
    : 'width="400" height="208" fetchpriority="high"'}>
<a data-start="route${i}" href="${guide}route/${routeId(route)}/"><span class="title">${words(route.name)}</span>
<span class="note">${words(route.days+' days · '+route.cities.length+' cities',route.days+' 天 · '+route.cities.length+' 座城市')}</span></a>
<button data-start="plan${i}" aria-label="Plan · ${escape(route.name)}" data-zh="规划 · ${escape(toChinese(route.name))}">${words('Plan','规划')}</button></article>`).join('');
  return `<style>${styles}</style>
<noscript><style>#overview nav{display:flex;min-height:58px}#overview .tabs,#overview button{display:none}#overview .sheet{overflow:auto;min-height:0;bottom:max(58px,var(--tabs));padding-bottom:24px}#overview .starts{display:none}</style></noscript>
<div id="overview">
<div class="map-window">${mapPicture(relief)}<span class="source">Natural Earth</span></div>
<section class="sheet"><div class="grip"></div>
<button class="regions" data-start="regions">${icon('layers',20)}${words('All regions','全部地区')}</button>
<h1>${words('Explore China','探索中国')}</h1>
<div class="starts">${shortcuts.map(([id,en,zh]) => `<button data-start="${id}">${icon(id)}${words(en,zh)}</button>`).join('')}</div>
<div class="more"><h2>${words('Featured routes')}</h2><a href="${guide}" data-start="routes">${words('See all')}</a></div>
<div class="cards">${cards}</div></section>
<form class="search" role="search" action="${guide}">${icon('search',20)}<input type="search" maxlength="120" placeholder="Search China" aria-label="Search cities, sights or food" data-zh="搜索中国" data-wide="Search cities, sights or food" data-wide-zh="搜索城市、景点或美食"><button type="button" data-start="account" aria-label="Account and settings" data-zh="账号与设置">${icon('account',22)}</button></form>
<div class="tabs"><span class="wide">China Atlas</span>${tabs.map(([id,title]) => `<button data-start="${id}">${id==='assistant'
  ? `<span class="tab-translate">${icon('translate',25)}${words(title)}</span><span class="tab-helper">${icon(id,25)}${words('Helper')}</span>`
  : icon(id,25)+words(title)}</button>`).join('')}</div>
<nav aria-label="Travel guides"><a href="${guide}" lang="en">China travel guides</a><a href="${guide}zh/" lang="zh-Hans">中国旅行攻略</a></nav>
</div>`;
}
