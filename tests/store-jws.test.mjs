import {fixtureNow} from './browser-clock.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import {signed,syntheticVerifier} from './store-certificates.mjs';
import {verifyStoreJWS} from '../server/store-jws.mjs';

const require=createRequire(import.meta.url);
const esbuild=require(require.resolve('esbuild',{paths:[require.resolve('tsx')]}));
const bundle=esbuild.buildSync({stdin:{contents:syntheticVerifier},bundle:true,write:false,
  platform:'browser',target:'es2022',globalName:'Store',format:'iife',minify:true}).outputFiles[0].text;
const worker=compileFunction(bundle+'\nreturn Store.verifyStoreJWS',['crypto'])({subtle:crypto.subtle});
const node=await import('data:text/javascript;base64,'+Buffer.from(syntheticVerifier).toString('base64'));
const payload={transactionId:'123',bundleId:'app.chinaatlas.travel',environment:'Production'};
test('real Apple G3 pin rejects even a correctly signed synthetic chain',async()=>{
  await assert.rejects(verifyStoreJWS(signed(payload)));
});
for(const [kind,verify] of [['local',node.verifyStoreJWS],['worker bundle',worker]]){
  test(kind+' verifies P-384 chain and ES256 leaf',async()=>assert.deepEqual(await verify(signed(payload)),payload));
  test(kind+' tolerates two minutes of Apple clock skew on notBefore, never ten',async()=>{
    assert.deepEqual(await verify(signed(payload,'ahead')),payload);
    await assert.rejects(verify(signed(payload,'too early')));
  });
  test(kind+' only a signed phone proof can use the expired chain at its signing date',async()=>{
    const start=Date.UTC(2020,0,1),end=Date.UTC(2021,0,1);
    for(const signedDate of [start,start+1,end]){
      const claims={...payload,signedDate},jws=signed(claims,'expired');
      assert.deepEqual(await verify(jws,{phone:true}),claims);
      await assert.rejects(verify(jws));
    }
    for(const signedDate of [start-1,end+1]){
      await assert.rejects(verify(signed({...payload,signedDate},'expired'),{phone:true}));
    }
  });
  for(const issue of ['wrong root','wrong issuer','wrong signature','wrong intermediate','missing extension','missing WWDR',
    'expired','four entries','another algorithm','changed payload','broken DER']){
    test(kind+' rejects '+issue,async()=>{
      await assert.rejects(verify(signed(payload,issue)));
      await assert.rejects(verify(signed({...payload,signedDate:fixtureNow()},issue),{phone:true}));
    });
  }
}
