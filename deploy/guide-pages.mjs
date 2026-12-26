import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {relative, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {photoFrame} from '../src/galleryModel.ts';
import {radius, size, themeCss} from '../src/themeTokens.ts';
import app from '../app.json' with {type:'json'};
import settings from './play-links.json' with {type:'json'};
import {guidePreview,illustratedCover} from './guide-assets.mjs';
import {publicGuides} from './guide-data.mjs';
import {guideIndex} from './guide-directory.mjs';

const links = readFileSync(new URL('guide-links.js', import.meta.url), 'utf8');
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const style = themeCss + `
*{box-sizing:border-box}
body{margin:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);background:var(--paper);color:var(--ink);font:${size.body}px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
header,main,footer{width:min(100% - 40px,760px);margin:auto}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
header{min-height:64px;font-weight:650}
header .brand{color:var(--ink);text-decoration:none}
a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;color:var(--accent);text-underline-offset:3px}
a[hidden]{display:none}
a:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:${radius.image}px;background:var(--pale)}
h1,h2,p,dl,dd,ol{margin:0}
h1{margin-top:20px;font-size:${size.title}px;line-height:1.15;letter-spacing:-.025em}
p{margin:10px 0 18px;font-size:${size.card}px;color:var(--soft)}
.actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
.primary{min-height:48px;padding:10px 24px;background:var(--accent-fill);color:var(--on-accent);border-radius:${radius.round}px;text-decoration:none;font-weight:650}
h2{margin:30px 0 8px;font-size:${size.heading}px}
dl>div,li{display:grid;grid-template-columns:minmax(94px,22%) 1fr;gap:12px;padding:14px 0;border-top:1px solid var(--separator)}
dt,li>span{font-size:${size.note}px;color:var(--soft)}
dt,strong{font-weight:600}
ol{padding:0;list-style:none}
li div span{display:block;color:var(--soft)}
nav{display:flex;gap:8px 16px;flex-wrap:wrap;margin-top:16px;font-size:${size.note}px}
section h2{scroll-margin-top:16px}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));column-gap:24px;margin-top:8px}
.cities{grid-template-columns:repeat(auto-fit,minmax(min(100%,126px),1fr));column-gap:16px}
.choices a{justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--separator);text-decoration:none}
.choices a:hover,.brand:hover{text-decoration:underline}
.choices span{flex:none;font-size:${size.small}px;color:var(--soft)}
footer{border-top:1px solid var(--separator);padding:12px 0 24px;margin-top:26px;justify-content:flex-start;font-size:${size.small}px;color:var(--muted)}
footer a{max-width:100%}
@media(max-width:480px){dl>div{display:block}dt{margin-bottom:4px}li{grid-template-columns:60px 1fr}.primary{width:100%}}
`;

export function storeUrl(store) {
  if (!store) return '';
  if (store !== 'https://play.google.com/store/apps/details?id=' + app.expo.android.package)
    throw Error('Use the China Atlas Google Play listing URL without tracking parameters.');
  return store;
}

function guidePath(path, lang) {
  return '/guides/' + (path ? path + '/' : '') + (lang === 'zh' ? 'zh/' : '');
}

function framing(credit) {
  if (!credit.focus) return '';
  const {left, top, width, height} = photoFrame(credit, 16, 9);
  const percent = (offset, space) => space ? Math.round(offset / space * 100) : 50;
  return ' style="object-position:' + percent(left, 16 - width) + '% ' + percent(top, 9 - height) + '%"';
}

function sectionLinks(sections, root, lang) {
  return sections.map(({heading, links}, i) => {
    const compact = links.every(link => !link.length);
    const items = links.map(({path, name, length}) =>
      `<a data-guide href="${root + guidePath(path, lang)}">${escape(name)}${length ? '<span>' + length + '</span>' : ''}</a>`);
    return `<section><h2 id="group-${i}">${escape(heading)}</h2>
<div class="choices${compact ? ' cities' : ''}">${items.join('\n')}</div></section>`;
  }).join('\n');
}

function breadcrumbs(index, canonical, title) {
  const data = {'@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:[
    {'@type':'ListItem', position:1, name:'China Atlas', item:index},
    {'@type':'ListItem', position:2, name:title, item:canonical},
  ]};
  return '<script type="application/ld+json">' + JSON.stringify(data).replaceAll('<','\\u003c') + '</script>';
}

export function guideHtml(guide, lang, web, image, card, store = '', staging = false, fallback = '') {
  const zh = lang === 'zh', {title, description, alt, app, area, days, advice, facts, sections, meta} = guide[lang];
  const base = web + guidePath(guide.path, 'en'), canonical = web + guidePath(guide.path, lang);
  const index = guidePath('', lang), directory = !guide.path;
  const sight = guide.path.startsWith('place/');
  const root = new URL(web).pathname;
  const {author, original, license, terms} = guide.credit ?? {};
  const region = guide.path.startsWith('journey/') ? guide.path.split('/')[1] : '';
  const pageTitle = escape(guide[lang].pageTitle), play = storeUrl(store);
  const text = (en, cn) => zh ? cn : en;
  const language = text('zh-Hans', 'en');
  const drawing = fallback ? ` id="sight-photo" data-fallback="${escape(fallback)}" data-label="${escape(title)} · ${text('travel illustration','旅行插画')}"` : '';
  const head = area ? text('Travel tips for ', '出行提示 · ') + area : text('Before you go', '出行提示');
  const action = play || root + '/' + (app ? app + '/' : '');
  const crop = guide.credit?.creditEn?.endsWith(' · cropped') ? text(' · cropped', ' · 已裁剪') : '';
  const changes = crop || guide.illustration || guide.credit.width * 9 === guide.credit.height * 16
    ? text('Resized for this page', '已调整图片尺寸')
    : text('Resized and may be cropped to fit', '已调整尺寸，显示时可能裁剪');
  return `<!doctype html>
<html lang="${text('en','zh-Hans')}"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">${staging ? '<meta name="robots" content="noindex,follow">' : ''}
<title>${pageTitle}</title>
<meta name="description" content="${escape(meta)}">
<link rel="canonical" href="${canonical}">
<link rel="sitemap" type="application/xml" href="${root}/sitemap.xml">
<link rel="alternate" hreflang="en" href="${base}">
<link rel="alternate" hreflang="zh-Hans" href="${base}zh/">
<link rel="alternate" hreflang="x-default" href="${base}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="China Atlas">
<meta property="og:locale" content="${text('en_GB','zh_CN')}">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${pageTitle}">
<meta property="og:description" content="${escape(meta)}">
<meta property="og:image" content="${escape(image)}">
<meta property="og:image:alt" content="${escape(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${escape(image)}">
<link rel="icon" href="${root}/favicon.ico">
${directory ? '' : breadcrumbs(web + index, canonical, title)}
<style>${style}</style></head>
<body${sight?' itemscope itemtype="https://schema.org/WebPage"':''}>
${sight?'<meta itemprop="image" content="'+escape(image)+'"><meta itemprop="name" content="'+escape(title)+'">':''}
<header><a class="brand" data-guide lang="en" href="${root + index}">China Atlas</a>
<a id="language" lang="${language}" hreflang="${language}" href="${new URL(base).pathname}${zh ? '' : 'zh/'}">${text('简体中文','English')}</a></header>
<main>
<img fetchpriority="high" width="640" height="360" src="${escape(card)}" alt="${escape(alt)}"${framing(guide.credit ?? {})}${drawing}>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
<div class="actions">
<a id="action" class="primary"${play ? ' data-play="1"' : ''} href="${escape(action)}">${play ? text('Get it on Google Play','在 Google Play 下载') : text('Open China Atlas','打开 China Atlas')}</a>
${directory ? '' : `<a id="shared"${play ? '' : ' class="primary"'} data-region="${region}" href="${root}/${region ? app : 'trips'}/" hidden>${text('Open shared trip','打开共享行程')}</a>`}
</div>
${directory ? `<nav aria-label="${text('Guide sections', '攻略分类')}">${sections.map(({heading}, i) => `<a href="#group-${i}">${escape(heading)}</a>`).join('')}</nav>`
  : `<h2>${escape(head)}</h2>
<dl>${facts.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('\n')}</dl>
<h2>${text('Day by day','每日安排')}</h2>
${(advice??[]).map(note => `<p>${escape(note)}</p>`).join('\n')}
<ol role="list">${days.map(([name, stops], i) => `<li><span>${text('Day ' + (i+1), '第 ' + (i+1) + ' 天')}</span><div><strong>${escape(name)}</strong>${stops ? '<span>' + escape(stops).replaceAll('\n','<br>') + '</span>' : ''}</div></li>`).join('\n')}</ol>`}
${sight ? `<h2>${text('Visiting tips','游览提示')}</h2>
${guide[lang].tips.map(tip=>'<p>'+escape(tip)+'</p>').join('\n')}
${guide[lang].transport?.length?`<h2>${text('Transport references','交通参考')}</h2>
<nav aria-label="${text('Transport references','交通参考')}">${guide[lang].transport.map(s=>'<a rel="noreferrer" href="'+escape(s.url)+'">'+escape(s.label)+'</a>').join('\n')}</nav>`:''}
<h2>${text('Official sources','官方来源')}</h2>
<p>${text('Checked ','核对日期 ')}${guide.verified}</p><nav aria-label="${text('Official sources','官方来源')}">
${guide[lang].sources.map(s=>'<a rel="noreferrer" href="'+escape(s.url)+'">'+escape(s.label)+(s.url.startsWith('http:')?' (HTTP)':'')+'</a>').join('\n')}</nav>` : ''}
${sectionLinks(sections, root, lang)}
</main>
<footer>${guide.illustration ? '<span>'+text('Travel illustration','旅行插画')+'</span>' : `<span>${text('Photo by','摄影')}</span><a rel="noreferrer" href="${escape(original)}">${escape(author)}</a>
<a rel="noreferrer" href="${escape(terms)}">${escape(license === 'Public domain' ? text(license,'公有领域') : license)}</a>${crop}
<span>${changes}</span>`}
<a href="${root}/terms/${zh?'zh/':''}">${text('Terms of use','使用条款')}</a></footer>
<script>${links}</script></body></html>\n`;
}

export function sitemap(guides, web, includeHome = false) {
  const urls = ['', ...guides.map(g => g.path)].flatMap(path => {
    const en = web + guidePath(path, 'en'), zh = web + guidePath(path, 'zh');
    return [en, zh].map(url => `<url><loc>${url}</loc>
<xhtml:link rel="alternate" hreflang="en" href="${en}"/>
<xhtml:link rel="alternate" hreflang="zh-Hans" href="${zh}"/>
<xhtml:link rel="alternate" hreflang="x-default" href="${en}"/></url>`);
  });
  if (includeHome) urls.unshift('<url><loc>'+web+'/</loc></url>');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>\n`;
}

// Run after the pack is indexed. Only existing, fingerprinted originals
// enter social cards. Small derivatives belong to these pages alone.
export async function writeGuidePages(output, web, photos, guides = publicGuides(), store = settings.store, hosting = {}) {
  const {origin, pathname} = new URL(web);
  const exported = new Map(photos.map(({path}) => [path.replace(/\.[a-f0-9]{20,}(?=\.)/, ''), path]));
  const drawings = new Map(), cards = new Map(), directory = resolve(output, 'guides');
  await mkdir(resolve(directory, 'photos'), {recursive:true});
  for (const guide of [guideIndex(guides), ...guides]) {
    // A photographed attraction keeps its own drawing for a failed image only.
    const sight = guide.path.startsWith('place/') ? guide.path.slice(6) : undefined;
    if (sight && !drawings.has(sight)) {
      const data=await illustratedCover(sight);
      const name=sight+'.'+createHash('sha256').update(data).digest('hex').slice(0,20)+'.jpg';
      await mkdir(resolve(output,'assets/illustrations'),{recursive:true});
      await writeFile(resolve(output,'assets/illustrations',name),data);
      drawings.set(sight,{path:pathname+'/assets/illustrations/'+name,input:data});
    }
    const drawing=drawings.get(guide.illustration);
    const fallback=guide.credit && drawings.get(sight)?.path;
    const path=drawing?.path ?? exported.get(pathname + '/assets/' + relative(process.cwd(), guide.file).replaceAll('\\', '/'));
    if (!path) throw Error('Missing public guide photograph for ' + guide.path);
    if (!cards.has(path)) {
      const name = createHash('sha256').update(path).digest('hex').slice(0, 20) + '.jpg';
      await writeFile(resolve(directory, 'photos', name), await guidePreview(drawing?.input ?? guide.file));
      cards.set(path, pathname + '/guides/photos/' + name);
    }
    const folder = resolve(directory, guide.path);
    await mkdir(resolve(folder, 'zh'), {recursive:true});
    for (const lang of ['en','zh']) {
      const html = guideHtml(guide, lang, web, origin + path, cards.get(path), store, hosting.target === 'staging', fallback);
      await writeFile(resolve(folder, lang === 'zh' ? 'zh/index.html' : 'index.html'), html);
    }
  }
  const hosted = hosting.target === 'production' || hosting.target === 'staging';
  await writeFile(resolve(output, 'sitemap.xml'), sitemap(guides, hosted ? hosting.productionWeb : web, hosted));
  // The directory cover is a public, credited derivative, outside the offline gallery.
  return cards.values().next().value;
}
