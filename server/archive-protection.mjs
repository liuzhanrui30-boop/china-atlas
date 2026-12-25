// Keep the recovery key separate from sign-in, storage and administrator credentials.
const encoder=new TextEncoder();
export async function protection(env){
  const key=env.ATLAS_ARCHIVE_KEY;
  if(typeof key!=='string'||!/^[0-9a-f]{64}$/.test(key)||/^0+$/.test(key)||
    [env.ATLAS_IDENTITY_SECRET,env.ATLAS_ADMIN_KEY,env.ATLAS_EXPORT_KEY].includes(key))
    throw Error('A separate private ATLAS_ARCHIVE_KEY is required.');
  const raw=Uint8Array.from(key.match(/../g),s=>parseInt(s,16));
  const aes=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
  const options=(name,iv)=>({name:'AES-GCM',iv,additionalData:encoder.encode('atlas-recovery-v1/'+name)});
  return {
    async put(name,data){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const ciphertext=await crypto.subtle.encrypt(options(name,iv),aes,data);
      const bytes=new Uint8Array(iv.length+ciphertext.byteLength);
      bytes.set(iv);bytes.set(new Uint8Array(ciphertext),iv.length);
      await env.ARCHIVES.put(name,bytes);
    },
    async get(name){
      const blob=await env.ARCHIVES.get(name);
      if(!blob)throw Error('Missing private archive object.');
      const bytes=new Uint8Array(await blob.arrayBuffer());
      return new Uint8Array(await crypto.subtle.decrypt(options(name,bytes.subarray(0,12)),aes,bytes.subarray(12)));
    }
  };
}

// Durably record an authenticated erasure request before removing live data.
// If the DB write loses its reply the restore still honours the request.
export async function rememberDeletion(env,record){
  if(!env?.ARCHIVES&&!env?.ATLAS_ARCHIVE_KEY)return;
  try{
    const storage=await protection(env);
    const key='erased/'+Date.now()+'-'+crypto.randomUUID();
    await storage.put(key,encoder.encode(JSON.stringify(record)));
  }catch{throw Object.assign(Error('Deletion journal unavailable.'),{status:503})}
}

export async function recoverySummary(env,now){
  if(!env?.ARCHIVES)return {recovery:'off'};
  try{
    const secure=await protection(env);
    const date=new Date(now).toISOString().slice(0,10);
    const base='copies/'+date+'/';
    const decoder=new TextDecoder();
    const bytes=await secure.get(base+'complete').catch(()=>null);
    if(bytes){
      const copy=JSON.parse(decoder.decode(bytes));
      if(copy.id===date&&Number.isSafeInteger(copy.parts)&&copy.parts>0)
        return {recovery:'ready',...(Number.isSafeInteger(copy.rowsWritten)&&copy.rowsWritten>=0?
          {snapshotRowsWritten:copy.rowsWritten}:{})};
    }else if(decoder.decode(await secure.get(base+'space'))===date)return {recovery:'space'};
  }catch{/* never expose a storage error, bucket, key or archive contents */}
  return {recovery:'missing'};
}

export async function recoveryStatus(env,now){
  return (await recoverySummary(env,now)).recovery;
}
