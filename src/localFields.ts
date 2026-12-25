type Fields=Record<string,unknown>;
export const record=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v);

export function storedObject(text:string|null):Fields{
  try{
    const value:unknown=JSON.parse(text??'null');
    if(record(value))return value;
  }catch{}
  return {};
}

// Carry only the difference between the raw local record and its allowlisted
// projection. A field deliberately removed from the projection by an
// edit must stay removed. Never attach private data by array position.
export function retain(incoming:unknown,raw:unknown,visible:unknown,localEdit=false):unknown{
  if(raw===visible)return incoming;
  if(localEdit&&visible===undefined)visible=Array.isArray(raw)?[]:{};
  if(Array.isArray(incoming)&&Array.isArray(raw)&&Array.isArray(visible)){
    const key=(v:Fields)=>v.id??(v.date&&v.city?v.date+'/'+v.city:undefined);
    const originals=new Map(raw.filter(record).map(v=>[key(v),v]));
    const projections=new Map(visible.filter(record).map(v=>[key(v),v]));
    const next=incoming.map(v=>record(v)&&key(v)!==undefined?retain(v,originals.get(key(v)),projections.get(key(v)),localEdit):v);
    // Only a local editor can write back opaque rows. A newer kind of
    // booking, expense or trip can sit alongside the rows it understands.
    if(localEdit&&raw.length!==visible.length){
      const known=new Set([...projections.keys(),...incoming.filter(record).map(key)]);
      for(const row of raw)if(record(row)&&typeof row.id==='string'&&!known.has(row.id))next.push(row);
    }
    return next;
  }
  if(!record(incoming)||!record(raw)||!record(visible))return incoming;
  const next={...incoming};
  for(const k of Object.keys(raw)){
    if(!Object.hasOwn(visible,k)&&!Object.hasOwn(next,k))Object.defineProperty(next,k,{value:raw[k],enumerable:true});
    else if(Object.hasOwn(next,k))next[k]=retain(next[k],raw[k],visible[k],localEdit);
    else if(localEdit&&k==='bookings'&&Array.isArray(raw[k])){
      const unseen=retain([],raw[k],visible[k],true) as unknown[];
      if(unseen.length)next[k]=unseen;
    }else if(localEdit&&k==='spending'&&record(raw[k])){
      const book=retain({entries:[]},raw[k],visible[k],true) as Fields;
      if(Array.isArray(book.entries)&&book.entries.length||Object.keys(book).length>1)next[k]=book;
    }
  }
  return next;
}
