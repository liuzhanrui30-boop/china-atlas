import {invalidateGuide} from './public-cache.mjs';
import { z } from 'zod';
import { places,cities } from '../src/catalog.ts';
import { bundledVersion,decodePackage } from '../src/guideSchema.ts';
import { chinaDate } from '../src/planner.ts';
import { looksPrivate } from '../src/privacy.ts';

const words=z.string().trim().min(1).max(360).refine(s=>!looksPrivate(s)&&!/(https?:|<script|javascript:)/i.test(s));
const allowed=z.strictObject({
  hours:words.optional(),price:words.optional(),reservation:words.nullable().optional(),
  closure:z.number().int().min(0).max(6).nullable().optional(),note:words.optional(),
}).refine(value=>Object.keys(value).length>0);
const inventory=places.map(p=>({id:p.id,name:cities[p.city].name+' / '+p.name,source:p.url,hours:p.hours,
  price:p.ticketCny??p.price,note:p.note,closure:p.closure,reservation:p.bookingTip||p.reservation,verified:p.verified}));
export async function publicGuide(db){
  const saved=await db.prepare('SELECT version,payload FROM atlas_guides WHERE id=?').bind(1).first();
  if(!saved || saved.version<=bundledVersion)return {schema:1,version:bundledVersion,places:{}};
  return decodePackage(JSON.parse(saved.payload));
}
export async function manageGuide(db,data,origin,cache){
  const current=await publicGuide(db);
  if(data?.action==='list')return {guide:current,inventory};
  if(!data||!['publish','remove'].includes(data.action)||!inventory.some(p=>p.id===data.id))return;
  if(data.version!==current.version)return {conflict:true};
  const date=chinaDate();
  const changes={...current.places};
  if(data.action==='remove'){
    if(!changes[data.id])return;
    delete changes[data.id];
  }else{
    const patch=allowed.safeParse(data.patch);
    if(!patch.success||data.checked!==true)return;
    changes[data.id]={...patch.data,verified:date};
  }
  const datePart=current.version.slice(0,10);
  const next=date>datePart?1:Number(current.version.slice(-3))+1;
  if(next>999)return;
  const version=(date>datePart?date:datePart)+'.'+String(next).padStart(3,'0');
  const payload=JSON.stringify(decodePackage({schema:1,version,places:changes}));
  if(new TextEncoder().encode(payload).byteLength>150000)return;
  const result=await db.prepare(`INSERT INTO atlas_guides(id,version,payload) VALUES(1,?,?)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version,payload=excluded.payload WHERE atlas_guides.version<=?`)
    .bind(version,payload,current.version).run();
  if(result.meta.changes)await invalidateGuide(db,origin,cache);
  return result.meta.changes?{version}:{conflict:true};
}
