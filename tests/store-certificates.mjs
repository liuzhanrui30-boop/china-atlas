import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fixtureNow} from './browser-clock.mjs';

const bytes=(...a)=>Buffer.from(a),concat=(...a)=>Buffer.concat(a);
function der(tag,...contents){
  const body=concat(...contents),n=body.length;
  const length=n<128?bytes(n):n<=255?bytes(129,n):bytes(130,n>>8,n&255);
  return concat(bytes(tag),length,body);
}
const seq=(...a)=>der(48,...a),int=n=>der(2,bytes(n)),oid=h=>der(6,Buffer.from(h,'hex'));
const name=s=>seq(der(49,seq(oid('550403'),der(12,Buffer.from(s)))));
const pair=(namedCurve='secp384r1')=>generateKeyPairSync('ec',{namedCurve});
const keys={root:pair(),other:pair(),wwdr:pair(),leaf:pair('prime256v1')};
const utc=s=>der(23,Buffer.from(s));
const ca=seq(oid('551d13'),der(1,bytes(255)),der(4,seq(der(1,bytes(255)))));
function cert(subject,issuer,marker,options={}){
  const ext=subject==='leaf'?[]:[ca];
  if(marker)ext.push(seq(oid(marker),der(4,der(5))));
  const algorithm=seq(oid('2a8648ce3d040303'));
  const tbs=seq(der(160,int(2)),int(1),algorithm,name(options.issuer??issuer),
    seq(utc(options.from??'200101000000Z'),utc(options.expired?'210101000000Z':'390430000000Z')),name(subject),
    keys[subject].publicKey.export({type:'spki',format:'der'}),der(163,seq(...ext)));
  return seq(tbs,algorithm,der(3,bytes(0),sign('sha384',tbs,keys[issuer].privateKey)));
}
const root=cert('root','root'),middle='2a864886f76364060201',purpose='2a864886f76364060b01';
const chain=[cert('leaf','wwdr',purpose),cert('wwdr','root',middle),root];
const pin='63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';
const file=new URL('../server/store-jws.mjs',import.meta.url);
const source=readFileSync(file,'utf8');
assert.ok(source.includes(pin));
// Replace only the trust anchor in the isolated test process. No server setting
// or request can select a different pin. Both paths run the real hash check.
export const syntheticVerifier=source.replace(pin,createHash('sha256').update(root).digest('hex'));
// The local server loads a second copy through tsx/cjs. Scope the synthetic
// root to this test's WebCrypto instance so both server loaders use it.
export function trustTestRoot(t){
  const digest=crypto.subtle.digest.bind(crypto.subtle);
  t.mock.method(crypto.subtle,'digest',async(name,data)=>{
    if(name==='SHA-256'&&root.equals(Buffer.from(data)))return Uint8Array.from(Buffer.from(pin,'hex')).buffer;
    return digest(name,data);
  });
}
export const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
export function signed(payload,issue){
  const certs=[...chain];
  if(issue==='wrong root')certs[2]=cert('other','other');
  if(issue==='wrong issuer')certs[0]=cert('leaf','other',purpose);
  if(issue==='wrong signature')certs[0]=cert('leaf','other',purpose,{issuer:'wwdr'});
  if(issue==='wrong intermediate')certs[1]=cert('wwdr','other',middle,{issuer:'root'});
  if(issue==='missing extension')certs[0]=cert('leaf','wwdr');
  if(issue==='missing WWDR')certs[1]=cert('wwdr','root');
  if(issue==='ahead'||issue==='too early'){
    const from=new Date(fixtureNow()+(issue==='ahead'?2:10)*60000).toISOString().replace(/[-:T]/g,'').slice(2,14)+'Z';
    certs[0]=cert('leaf','wwdr',purpose,{from});
  }
  if(issue==='expired')certs[0]=cert('leaf','wwdr',purpose,{expired:true});
  if(issue==='four entries')certs.push(root);
  if(issue==='broken DER')certs[0]=certs[0].subarray(0,-1);
  const header=encode({alg:issue==='another algorithm'?'ES384':'ES256',x5c:certs.map(b=>b.toString('base64'))});
  const content=header+'.'+encode(payload);
  const signature=sign('sha256',Buffer.from(content),{key:keys.leaf.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  return (issue==='changed payload'?header+'.'+encode({changed:true}):content)+'.'+signature;
}
