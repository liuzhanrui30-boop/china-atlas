import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSync} from '../server/sync.mjs';
import {require as load} from 'tsx/cjs/api';
const {tripCode}=load('../src/transfer.ts',import.meta.url);
const {buildTrip,defaultPreferences}=load('../src/planner.ts',import.meta.url);
test('private account, one-use invite, stale edit, revoke and delete',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const call=(action,token,fields={})=>handleSync(db,{action,token,...fields});
 const a=call('create').token,b=call('create').token;
 const init=call('read',a);
 const code=tripCode({...buildTrip(defaultPreferences()),stays:{beijing:'PRIVATE'}});
 const pushed=call('push',a,{...init,code});
 assert.throws(()=>call('push',a,{...pushed,code:'#journey=1.yn.2032-12-30.222.2.Comfort.smart.0.'}));
 assert.ok(!pushed.code.includes('PRIVATE'));
 assert.equal(call('read',b).code,null);
 const invitation=call('invite',a);
 const joined=call('join',b,invitation);
 assert.equal(joined.code,code);
 assert.throws(()=>call('join',b,invitation));
 const regional='#journey=1.gx.2032-12-30.01.2.Comfort.smart.0.';
 call('push',b,{...joined,code:regional});
 assert.equal(call('read',a).code,regional);
 assert.throws(()=>call('push',a,pushed),/conflict/);
 call('revoke',a);
 assert.equal(call('read',b).code,null);
 assert.throws(()=>call('push',b,joined));
 call('delete',a);
 assert.throws(()=>call('read',a));
 }finally{db.close()}
});
