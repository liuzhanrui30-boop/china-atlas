// Same Albers projection as the national map and its offline terrain.
export function projectRegion({lon,lat}:{lon:number;lat:number}){
  const r=Math.sqrt(1332423.38-1174718.2*Math.sin(lat*Math.PI/180));
  const a=(lon-105)*.01007142714;
  return {x:369.3+r*Math.sin(a),y:r*Math.cos(a)-598.5};
}
