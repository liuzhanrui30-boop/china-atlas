import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {distance} from './wikidata-points.mjs';

const require=createRequire(import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL('../src/'+name+'.json',import.meta.url),'utf8'));
const pair=({lon,lat})=>[lon,lat];

// The data adapter is the only part that needs the repository's TypeScript loader.
// Keep the source address of every physical record, including duplicate guide pins.
export function inventory(){
  const {cities,cityIds,places}=require('../src/catalog.ts');
  const {toChinese}=require('../src/language.ts');
  const {centers}=require('../src/weatherCities.ts');
  const {regionalGuide}=require('../src/regionPlan.ts');
  const {diningGuide}=require('../src/diningGuide.ts');
  const coords=read('dayPoints'),stations=read('dayStations'),transport=read('transportIndex');
  const evening=read('dayEvenings'),walks=read('dayEveningStops');
  const routes=read('regionRoutes'),locations=read('regionLocations');
  const rows=[],byId=new Map(places.map(p=>[p.id,p]));
  function add(source,kind,city,names,stored,extra={}){
    const {name,chinese}=cities[city];
    if(!Array.isArray(stored)||stored.length!==2||!stored.every(Number.isFinite))throw Error('Invalid point '+source);
    rows.push({source:'src/'+source,kind,city,cityName:name,zhCity:chinese,names,stored,
      center:coords[city].center,mainland:!['hongkong','macao','taipei'].includes(city),...extra});
  }
  const closest=point=>cityIds.slice().sort((a,b)=>distance(point,coords[a].center)-distance(point,coords[b].center))[0];
  for(const c of cityIds){
    const data=coords[c],place=cities[c],key='dayPoints.json#'+c+'.',names=[place.name,place.chinese];
    add(key+'center','city',c,names,data.center);
    add('weatherCities.ts#'+c,'city',c,names,[centers[c][1],centers[c][0]]);
    for(const [id,point] of Object.entries(data.sights)){
      const sight=byId.get(id);
      if(!sight||sight.city!==c)throw Error('Unlabelled sight '+id);
      add(key+'sights.'+id,'sight',c,[sight.name,toChinese(sight.name)],point);
    }
    for(const [area,point] of Object.entries(data.hotels)){
      add(key+'hotels.'+area,'base',c,[area,toChinese(area)],point);
    }
    for(const [code,point] of Object.entries(data.airports)){
      const airport=transport.find(t=>t[0]==='air'&&t[3]===code);
      add(key+'airports.'+code,'airport',c,airport?[airport[2]+' Airport',airport[1]]:[code,place.chinese+'机场'],point);
    }
    const dining=diningGuide[c];
    add(key+'dining','dining',c,[dining.name,dining.zh],data.dining);
    for(const [file,records] of [['dayEvenings',evening[c]],['dayEveningStops',walks[c]]]){
      records.forEach((s,i)=>add(file+'.json#'+c+'.'+i,'evening',c,s.name,s.wgs84));
    }
  }
  for(const [name,point] of Object.entries(stations)){
    const port=name.endsWith('碼頭');
    const city=cityIds.find(c=>name.startsWith(cities[c].chinese))??closest(point);
    const rail=transport.find(t=>t[0]==='rail'&&t[1]===name);
    const en=port?(name.startsWith('香港')?'Hong Kong Macau Ferry Terminal':'Outer Harbour Ferry Terminal'):
      rail?rail[2]+' railway station':toChinese(name)===name?cities[city].name+' railway station':name;
    // Zhuhai station serves Macao trips across the border. The nearest
    // catalogue city must not suppress the mainland datum check.
    const zhuhai=name==='珠海站'?{cityName:'Zhuhai',zhCity:'珠海',mainland:true}:{};
    add('dayStations.json#'+name,port?'pier':'station',city,[en,name],point,zhuhai);
  }
  for(const c of ['beijing','xian','shanghai']){
    for(const g of read('sightGuides/'+c)){
      const p=byId.get(g.id)??regionalGuide(g.id.slice(0,-1)).stops[Number(g.id.at(-1))];
      // Named outings have no survey yet. Do not assign the planning
      // base coordinates to them or send them to the point matcher.
      if(p.outing&&g.wgs84===undefined)continue;
      add('sightGuides/'+c+'.json#'+g.id,'sight',c,[p.name,p.chinese??toChinese(p.name)],g.wgs84);
    }
  }
  for(const [region,route] of Object.entries(routes)){
    for(const [i,b] of route.bases.entries()){
      const point=pair(b),city=closest(point);
      add('regionRoutes.json#'+region+'.bases.'+i,'base',city,[b.area,b.areaZh],point,
        {cityName:b.en,zhCity:b.zh,center:point,regional:true});
    }
  }
  for(const [id,record] of Object.entries(locations)){
    const region=id.slice(0,-1),index=Number(id.at(-1)),stop=regionalGuide(region).stops[index];
    const base=routes[region].bases[stop.base],point=pair(record),city=closest(pair(base));
    add('regionLocations.json#'+id,'sight',city,[stop.name,stop.chinese],point,
      {cityName:base.en,zhCity:base.zh,center:pair(base),regional:true,
        seed:/^Q[1-9]\d*$/.test(record.source)?record.source:undefined});
  }
  if(new Set(rows.map(r=>r.source)).size!==rows.length)throw Error('Duplicate point key');
  return rows;
}
