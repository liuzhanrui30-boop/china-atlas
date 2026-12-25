// Everything in this directory is resolved during export. Only plain links,
// public labels and the selected page's content are sent to the browser.
const languages = ['en', 'zh'];
const kind = guide => guide.path.split('/')[0];
const english = new Intl.ListFormat('en-GB');
const brand = ' · China Atlas';
const duration = n => n + (n === 1 ? ' day' : ' days');

function metadata(guide, lang, cities) {
  const zh = lang === 'zh', {title, days, description} = guide[lang], n = days.length;
  const names = guide.visits?.map(id => cities.get(id)[lang].title);
  const area = guide.region?.[lang];
  let headline, location;
  if (area) {
    location = area;
    headline = zh ? (title.startsWith(area) ? title : area + ' · ' + title) + ' ' + n + ' 日行程'
      : title.includes(area) ? title + ' in ' + duration(n) : area + ' in ' + duration(n) + ': ' + title;
  } else if (names) {
    location = zh ? names.join('、') : english.format(names);
    const citiesInTitle = names.some(name => title.includes(name));
    const full = zh ? title + '：' + names.join(' → ') + ' ' + n + ' 日行程'
      : title + ': ' + location + ' in ' + duration(n);
    const from = title + ': ' + duration(n) + ' from ' + names[0];
    headline = !citiesInTitle && full.length <= 60 ? full
      : !zh && !citiesInTitle && from.length <= 60 ? from
      : title + (zh ? ' ' + n + ' 日行程' : title.includes(':') ? ' in ' + duration(n) : ': ' + n + '-day route');
  } else {
    location = title;
    headline = title + (zh ? ' ' + n + ' 日行程和旅行提示' : ': ' + n + '-day plan and travel tips');
  }
  // Keep the destination and duration intact when there is no room for the brand.
  const pageTitle = headline.length + brand.length <= 60 ? headline + brand : headline;
  const lead = zh ? location + ' ' + n + ' 日行程。' : duration(n) + ' in ' + location + '. ';
  const summary = lead + description;
  const meta = summary.length <= 155 ? summary : lead + description.split(/(?<=[.。])\s*/)[0];
  if (pageTitle.length > 60 || meta.length > 155) throw Error('Check guide copy for ' + guide.path);
  return {pageTitle, meta};
}

// The haversine term alone gives the ordering. Do not imply road distance
// or travel time, especially for regions with few published guides.
function proximity([lat, lon], [otherLat, otherLon]) {
  const rad = Math.PI / 180;
  return Math.sin((otherLat - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(otherLat * rad) * Math.sin((otherLon - lon) * rad / 2) ** 2;
}

function link(guide, lang) {
  const {title, days} = guide[lang], area = guide.region?.[lang];
  const name = area && !title.includes(area) ? area + ' · ' + title : title;
  return {path:guide.path, name, length:guide.visits ? (lang === 'zh' ? days.length + ' 天' : duration(days.length)) : ''};
}

function sections(groups, lang) {
  return groups.filter(([, , items]) => items.length).map(([en, zh, items]) => ({
    heading:lang === 'zh' ? zh : en, links:items.map(item => link(item, lang)),
  }));
}

export function connectGuides(guides) {
  const cities = new Map(guides.filter(g => g.point).map(g => [g.path.slice(5), g]));
  const routes = guides.filter(g => g.visits);
  for (const guide of guides) {
    const groups = [];
    if (guide.point) {
      const id = guide.path.slice(5);
      const through = routes.filter(g => g.visits.includes(id));
      const other = routes.filter(g => g.areaCities?.includes(id) && !g.visits.includes(id));
      const nearest = [...cities.values()].filter(g => g !== guide)
        .sort((a, b) => proximity(guide.point, a.point) - proximity(guide.point, b.point)).slice(0, 2);
      groups.push(['Routes through ' + guide.en.title, '途经' + guide.zh.title + '的路线', through]);
      for (const g of other) groups.push(['More in ' + g.region.en, g.region.zh + '的其他路线', [g]]);
      groups.push(['Nearest cities in China Atlas', '攻略中距离最近的城市', nearest]);
    } else {
      groups.push(['Cities on this route', '沿途城市', guide.visits.map(id => cities.get(id))]);
      if (guide.region) {
        const other = guide.areaCities.filter(id => !guide.visits.includes(id));
        groups.push(['More in ' + guide.region.en, guide.region.zh + '的其他城市', other.map(id => cities.get(id))]);
      }
    }
    for (const lang of languages) {
      Object.assign(guide[lang], metadata(guide, lang, cities), {sections:sections(groups, lang)});
    }
  }
  return guides;
}

export function guideIndex(guides) {
  const cover = guides.find(g => g.path === 'city/beijing') ?? guides[0];
  function content(lang) {
    const zh = lang === 'zh';
    const groups = [
      ['Cities', '城市', guides.filter(g => kind(g) === 'city')],
      ['Featured routes', '精选路线', guides.filter(g => kind(g) === 'route')],
      ['Regional routes', '地区路线', guides.filter(g => kind(g) === 'journey')],
    ];
    const lists = sections(groups, lang);
    const order = new Intl.Collator(zh ? 'zh-CN' : 'en-GB');
    for (const list of lists) list.links.sort((a, b) => order.compare(a.name, b.name));
    const title = zh ? '中国旅行攻略' : 'China travel guides';
    const description = zh ? '按城市或路线查看每日行程、旅行季节和当地风味。'
      : 'Find a city or route for your trip to China. See day plans, when to go and local food.';
    return {title, description, meta:description, alt:cover[lang].alt, sections:lists, app:'',
      pageTitle:title + (zh ? '：城市和路线' : ': cities and routes') + brand};
  }
  return {path:'', file:cover.file, credit:cover.credit, en:content('en'), zh:content('zh')};
}
