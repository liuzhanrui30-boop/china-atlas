import {digest,fail,randomKey,signerFor,statement} from './access.mjs';
import {requireIdentity} from './identity-guard.mjs';

async function tokenFor(sign,ref){
  const v=await sign('apple-account-v1',ref);
  return [v.slice(0,8),v.slice(8,12),'4'+v.slice(13,16),'8'+v.slice(17,20),v.slice(20,32)].join('-');
}
// A missing StoreKit token has no issuer to look up. Bind SQL NULL so it
// cannot match anyone's digest, including an unindexed legacy account.
export const tokenHash=uuid=>uuid===undefined?null:digest('apple-account\0'+uuid);
const retry=()=>fail(503,'store_retry');

// Both stores use the same random handle. Publish it and the Apple digest
// together, even for a Play-only buyer. A racing issuer reads the winner.
export async function issueStoreAccount(env,home){
  await requireIdentity(env);
  const db=env.DB,sign=await signerFor(env.ATLAS_IDENTITY_SECRET);
  for(let attempt=0;attempt<2;attempt++){
    const row=await statement(db,'SELECT store_ref,apple_token_hash FROM atlas_travelers WHERE home=?',home).first();
    if(!row)fail(401);
    const ref=row.store_ref??randomKey().slice(0,32);
    const appAccountToken=await tokenFor(sign,ref),hash=await tokenHash(appAccountToken);
    if(row.apple_token_hash===hash)return {ref,appAccountToken};
    if(row.apple_token_hash!==null)retry();
    const write=await statement(db,`UPDATE atlas_travelers SET store_ref=?,apple_token_hash=?
      WHERE home=? AND store_ref IS ? AND apple_token_hash IS NULL`,ref,hash,home,row.store_ref).run();
    if(write.meta.changes)return {ref,appAccountToken};
  }
  retry();
}

// Only pre-0020 references can still be pending. Each page reads the partial
// index and updates surviving rows by unique store_ref in one statement.
// No key or token is stored in the patch, and no lock spans WebCrypto work.
const pageSize=2000,maxPages=10;
const pending=`FROM atlas_travelers INDEXED BY atlas_apple_unindexed
  WHERE apple_token_hash IS NULL AND store_ref>''`;
async function indexLegacy(env){
  const db=env.DB;
  let sign;
  for(let page=0;page<maxPages;page++){
    const {results}=await statement(db,`SELECT store_ref ${pending} ORDER BY store_ref LIMIT ?`,pageSize).all();
    if(!results.length)return;
    if(!sign){
      await requireIdentity(env);
      sign=await signerFor(env.ATLAS_IDENTITY_SECRET);
    }
    const hashes=Object.create(null);
    for(let i=0;i<results.length;i+=100){
      await Promise.all(results.slice(i,i+100).map(async({store_ref:ref})=>{
        hashes[ref]=await tokenHash(await tokenFor(sign,ref));
      }));
    }
    await statement(db,`UPDATE atlas_travelers SET apple_token_hash=patch.value
      FROM json_each(?) AS patch WHERE store_ref=patch.key AND apple_token_hash IS NULL`,JSON.stringify(hashes)).run();
    if(results.length<pageSize)return;
  }
}

export async function checkTokenOwner(env,home,hash){
  if(hash===null)return;
  const owner=()=>statement(env.DB,'SELECT home FROM atlas_travelers WHERE apple_token_hash=?',hash).first();
  let found=await owner();
  if(!found){
    await indexLegacy(env);
    found=await owner();
    // Do not release an undelivered purchase if the index is incomplete.
    if(!found&&await statement(env.DB,`SELECT 1 ${pending} LIMIT 1`).first())retry();
  }
  if(found&&found.home!==home)fail(409,'purchase_conflict');
}
