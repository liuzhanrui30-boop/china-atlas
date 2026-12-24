// node node_modules/tsx/dist/cli.mjs tests/print-guides.ts [--r5d]
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {cities,cityIds,places} from '../src/catalog';
import {hasReading,holidays,loadCityReading,mealNames,months} from '../src/cityReading';
import {toChinese} from '../src/language';
import {loadSightGuides,type Pair} from '../src/sightGuides';

async function printGuides() {
  const first = new Set(['beijing','chengdu','chongqing','guangzhou','guilin','hangzhou','hongkong','lijiang','shanghai','suzhou','xian','zhangjiajie']);
  const last = new Set(['urumqi','chengde','datong','pingyao','hohhot','jingdezhen','guiyang','shenyang','yanji','yinchuan','xining','lhasa','kashgar','taipei']);
  const onlyLast = process.argv.includes('--r5d');
  const review = readFileSync('docs/content-to-check.md','utf8').split('## R5d · indoor venue closure review')[1];
  const table = review?.split(/\r?\n\r?\n/).find(block=>block.startsWith('| City · 城市 |'));
  if (!table) throw new Error('Missing R5d indoor venue table');
  mkdirSync('dist/review/R5d',{recursive:true});
  writeFileSync('dist/review/R5d/indoor-venues.txt',table.trimEnd().replace(/\r/g,'')+'\n');
  const words = new Intl.Segmenter('zh-CN',{granularity:'word'});
  for (const id of cityIds.filter(hasReading)) {
    if (onlyLast && !last.has(id)) continue;
    const dir = 'dist/review/R5'+(first.has(id)?'':last.has(id)?'d':'b');
    mkdirSync(dir,{recursive:true});
    const city = cities[id], g = (await loadCityReading(id))!;
    const records = Object.values(await loadSightGuides(id));
    const lines:string[] = [];
    const add = (label:string, pair:Pair) => lines.push(label+'   '+pair[0]+'\n    '+pair[1]);
    const en = g.intro[0].split(/\s+/).length;
    const zh = [...words.segment(g.intro[1])].filter(w=>w.isWordLike).length;
    const count = places.filter(p=>p.city===id).length;
    console.log(id, count, 'catalogue +', records.length-count, 'regional, intro EN / ZH', en, zh);
    lines.push(city.name+'  /  '+city.chinese, '');
    add('Introduction · 简介',g.intro);
    add('Who it suits · 适合谁',g.suits);
    add('Stay · 玩几天',g.stay);
    lines.push('\nNeighbourhoods · 街区');
    for (const area of g.areas) add(area.name.join(' / '),area.note);
    lines.push('\nTypical city temperatures and crowds · 市区常见气温与客流');
    add('Holidays · 节假日',holidays);
    g.months.forEach((m,n) => add(months[n]+' / '+(n+1)+'月  '+m.low+' to '+m.high+' °C',m.note));
    lines.push('\nWhat to eat · 吃什么');
    g.meals.forEach((note,n)=>add(mealNames[n]!.join(' / '),note));
    add('\nGetting around · 交通指南',g.transport);
    lines.push('\nDay trips · 周边一日游');
    for (const trip of g.trips) add(trip.name.join(' / '),trip.note);
    add('\nCustoms · 当地习惯',g.customs);
    lines.push('\nCommon mistakes · 容易出错的地方');
    g.mistakes.forEach((m,n)=>add(String(n+1),m));
    for (const r of records) {
      const p = places.find(p=>p.id===r.id);
      const name = p ? p.name+' / '+toChinese(p.name) : r.id==='bj3' ? 'Capital Museum / 首都博物馆' : 'Mount Hua / 华山';
      lines.push('\n'+name+'  ['+r.id+']  '+r.steps.reduce((n,s)=>n+s.minutes,0)+' min / 分钟');
      add('Why · 看点',r.why);
      add('Start · 起点',r.entry);
      r.steps.forEach((s,n)=>lines.push('  '+(n+1)+'. '+s.minutes+' min  '+s.name.join(' / ')));
      add('Photo · 拍照',r.photo);
      add('Avoid · 提醒',r.avoid);
      add('Children · 亲子',r.children);
      add('Access · 通行',r.access);
      if (r.passport!==undefined) lines.push(r.passport?'Original passport · 护照原件':'No passport for public walk · 公共步行路线无需出示护照');
      if (r.ahead) lines.push('Up to '+r.ahead+' days ahead · 最多提前 '+r.ahead+' 天');
      for (const a of r.again??[]) {
        add('Return to step '+(a.focus+1)+' · 再访',a.why);
        add('Avoid · 提醒',a.avoid);
      }
    }
    writeFileSync(dir+'/'+id+'.txt',lines.join('\n')+'\n');
  }
}
void printGuides();
