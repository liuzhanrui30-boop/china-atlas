// Read amounts from the reviewed admission text, never from the trip budget.
// A currency mark is required. Dates, ages, heights and opening hours are not fares.
const money=/(?:¥|HK\$|NT\$|MOP )\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?/g;
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const monthDay=(month:string,day:string)=>100*(months.indexOf(month.slice(0,3))+1)+Number(day);

function yuanRange(fares:string[]){
  const ordered=fares.map(s=>s.slice(1)).sort((a,b)=>Number(a)-Number(b));
  return '¥'+ordered[0]+(ordered[0]===ordered.at(-1)?'':'–'+ordered.at(-1));
}

function seasonal(text:string,date:string|undefined,zh:boolean){
  // Month-only tariffs put the amount first. Exact dates put it after the
  // interval, sometimes with a separate bus fare. Ignore combo upgrades.
  const rates=[
    ...Array.from(text.matchAll(/(¥\d+) ([A-Z][a-z]{2})–([A-Z][a-z]{2})/g),
      ([,fare,start,end])=>({from:monthDay(start!,'1'),until:monthDay(end!,'31'),fare:fare!,bus:undefined})),
    ...Array.from(text.matchAll(/(\d+) ([A-Z][a-z]+)–(\d+) ([A-Z][a-z]+) (¥\d+)(?: plus (¥\d+) for the bus)?/g),
      ([,d1,m1,d2,m2,fare,bus])=>({from:monthDay(m1!,d1!),until:monthDay(m2!,d2!),fare:fare!,bus})),
  ];
  if(!rates.length)return;
  const day=date?Number(date.slice(5,7))*100+Number(date.slice(8)):undefined;
  const rate=day&&rates.find(({from,until})=>from<=until?day>=from&&day<=until:day>=from||day<=until);
  if(rate)return rate.fare+(rate.bus?(zh?' + 观光车 '+rate.bus:' + '+rate.bus+' bus'):'');
  return yuanRange(rates.map(r=>r.fare))+(rates.some(r=>r.bus)?(zh?' + 观光车':' + bus'):'');
}

// These amounts pay for an extra, not for entry to the public area.
const extras=[
  ['ferry','ferry','渡轮'],['gallery','gallery','展馆'],['wheel','wheel','摩天轮'],
  ['Huashi House','Huashi House','花石楼'],['rides','rides','骑马'],['academy','academy','书院'],
  ['museum','museum','博物馆'],['three-sight ticket','sight pass','景点联票'],
] as const;

export function compactTariff(text:string,date:string|undefined,zh:boolean,word:string){
  const fares=text.match(money);
  if(!fares)return word;
  const first=fares[0]!;
  const rate=seasonal(text,date,zh);
  if(rate)return rate;

  // Regular and designated days each list adult, teen and child fares in that order.
  const adult=/Regular days (¥\d+).*Designated days (¥\d+)/.exec(text);
  if(adult)return adult[1]+(zh?' 或 ':' or ')+adult[2];
  const single=/\badults?(?: (?:ticket|fare|admission))?[: ]+\s*(¥\d+(?:\.\d+)?)/i.exec(text);
  if(single)return (zh?'成人 ':'Adult ')+single[1];
  // Wuzhen lists three adult options before the reduced tickets.
  const zones=/^East (¥\d+), West (¥\d+), both (¥\d+)/.exec(text);
  if(zones)return yuanRange(zones.slice(1));
  if(text.startsWith('Peak / off season.'))return yuanRange(fares)+(zh?'，分景点计价':' by site');
  if(text.includes('off-peak')||text.includes('in winter'))return yuanRange(fares);
  if(text.startsWith('List price ')&&fares[1])return zh?'挂牌 '+first+'，售价 '+fares[1]:'Listed '+first+', sale '+fares[1];
  if(text.startsWith('The resort advertises tickets from '))return first+(zh?' 起':'+')+' · '+word;
  if(text.includes('general '+first+' price'))return first+' · '+word;

  if(/\bfree\b/i.test(text)){
    const extra=extras.find(([key])=>text.includes(key));
    if(extra){
      const free=text.includes('often free')?(zh?'通常免费':'Often free'):(zh?'免费':'Free');
      const value=zh?first.replace(/^HK\$(.+)/,'$1 港元').replace(/^MOP (.+)/,'$1 澳门元'):first;
      const cost=/\babout|approximately/.test(text)?(zh?'约 ':'about ')+value:
        text.includes('from ')?(zh?value+' 起':'from '+value):value;
      return free+' · '+(zh?extra[2]+(cost.startsWith('约')?'':' '):extra[1]+' ')+cost;
    }
  }
  if(first.startsWith('NT$'))return zh?'新台币 '+first.slice(3)+' 元':first;
  if(text.includes('shuttle and cable car extra'))return first+(zh?' + 接驳车':' + shuttle');
  if(text.includes('Sightseeing bus ')&&fares[1])return first+(zh?' + 观光车 '+fares[1]:' + '+fares[1]+' bus');
  if(text.includes('Drum Tower /')&&fares[1])
    return zh?'鼓楼 '+first+' · 钟楼 '+fares[1]:'Drum '+first+' · Bell '+fares[1];
  if(text.includes('one way /')&&fares[1])
    return zh?'单程 '+first+' · 往返 '+fares[1]:first+' one way · '+fares[1]+' return';
  if(text.startsWith('Tourist ferry'))return zh?'往返船票 '+first+' 起':'Return ferry from '+first;
  if(text.startsWith('View '))return zh?'观景 '+first:first+' to view';
  if(text.includes('combined ticket')||text.startsWith('Included in'))return zh?first+' 通票':first+' pass';
  if(text.startsWith('Tastings from'))return zh?'品鉴 '+first+' 起':'Tastings from '+first;

  const before=text.slice(0,text.indexOf(first));
  const from=/\bfrom\b/i.test(before),about=/\babout\b/i.test(before);
  if(/^Peak[ -]season|in season/.test(text)){
    const shuttle=fares[1]&&text.includes('shuttle')?(zh?' + 接驳车 '+fares[1]:' + '+fares[1]+' shuttle'):'';
    return (zh?'旺季约 ':shuttle?'Peak · about ':'Peak season about ')+first+shuttle;
  }
  if(from&&about)return zh?'约 '+first+' 起':'From about '+first;
  if(from)return zh?first+' 起':'From '+first;
  return about?(zh?'约 ':'About ')+first:first;
}
