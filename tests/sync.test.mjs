import './watch-plans.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSync} from '../server/sync.mjs';
import {require as load} from 'tsx/cjs/api';
const {tripCode}=load('../src/transfer.ts',import.meta.url);
const {buildTrip,defaultPreferences}=load('../src/planner.ts',import.meta.url);
test('private account, one-use invite, stale edit, revoke and delete',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const call=(action,token,fields={})=>handleSync(db,{action,token,...fields});
 const a=(await call('create')).token,b=(await call('create')).token;
 const init=await call('read',a);
 const code=tripCode({...buildTrip(defaultPreferences()),stays:{beijing:'PRIVATE'}});
 const pushed=await call('push',a,{...init,code});
 await assert.rejects(()=>call('push',a,{...pushed,code:'#journey=1.yn.2032-12-30.222.2.Comfort.smart.0.'}));
 assert.ok(!pushed.code.includes('PRIVATE'));
 assert.equal((await call('read',b)).code,null);
 const invitation=await call('invite',a);
 const joined=await call('join',b,invitation);
 assert.equal(joined.code,code);
 await assert.rejects(()=>call('join',b,invitation));
 const regional='#journey=1.gx.2032-12-30.01.2.Comfort.smart.0.';
 await call('push',b,{...joined,code:regional});
 assert.equal((await call('read',a)).code,regional);
 await assert.rejects(()=>call('push',a,pushed),/conflict/);
 await call('revoke',a);
 assert.equal((await call('read',b)).code,null);
 await assert.rejects(()=>call('push',b,joined));
 await call('delete',a);
 await assert.rejects(()=>call('read',a));
 }finally{db.close()}
});
