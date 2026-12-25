// Restricted X.509 reader for the App Store's three-certificate EC chain.
// No Node imports, dynamic trust store, network lookups or caller-selected pins.
export const appleClockSkewMs=5*60*1000;
const appleG3='63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';
const utf8=new TextEncoder(),text=new TextDecoder('utf-8',{fatal:true});
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function check(ok){if(!ok)throw Error('Invalid store signature')}
function base64(s){
  check(typeof s==='string'&&s.length>0&&s.length<=16384);
  const raw=atob(s);
  check(btoa(raw)===s);
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function unurl(s){
  check(/^[A-Za-z0-9_-]+$/.test(s));
  return base64(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4));
}
const json=s=>JSON.parse(text.decode(unurl(s)));

function reader(bytes){
  let i=0;
  function take(tag){
    const start=i;
    check(i+2<=bytes.length&&bytes[i++]===tag);
    let n=bytes[i++];
    if(n>=128){
      const count=n-128;
      check((count===1||count===2)&&i+count<=bytes.length&&bytes[i]!==0);
      n=bytes[i++];
      if(count===2)n=n*256+bytes[i++];
      check(n>=128);
    }
    check(i+n<=bytes.length);
    const body=bytes.subarray(i,i+n);
    i+=n;
    return {body,raw:bytes.subarray(start,i)};
  }
  const get=tag=>take(tag).body;
  return {take,get,peek:()=>bytes[i],sequence:()=>reader(get(48)),end:()=>check(i===bytes.length)};
}
function sequence(bytes){
  const r=reader(bytes),s=r.sequence();
  r.end();
  return s;
}
function date(r){
  const tag=r.peek();
  check(tag===23||tag===24);
  let value=text.decode(r.get(tag));
  if(tag===23)value=(Number(value.slice(0,2))>=50?'19':'20')+value;
  check(/^\d{14}Z$/.test(value));
  const n=Date.UTC(+value.slice(0,4),+value.slice(4,6)-1,+value.slice(6,8),+value.slice(8,10),+value.slice(10,12),+value.slice(12,14));
  check(new Date(n).toISOString().replace(/[-:T]/g,'').replace('.000','')===value);
  return n;
}
function signature(bytes,width){
  check(bytes[0]===0);
  const pair=sequence(bytes.subarray(1)),raw=new Uint8Array(2*width);
  for(const offset of [0,width]){
    let n=pair.get(2);
    check(n.length&&n[0]<128&&(n[0]!==0||n[1]>=128));
    if(n[0]===0)n=n.subarray(1);
    check(n.length<=width);
    raw.set(n,offset+width-n.length);
  }
  pair.end();
  return raw;
}
function extensions(r){
  const list=sequence(r.get(163)),seen=new Set();
  let ca=false;
  while(list.peek()!==undefined){
    const ext=list.sequence(),oid=hex(ext.get(6));
    check(oid&&!seen.has(oid));
    seen.add(oid);
    if(ext.peek()===1)check(hex(ext.get(1))==='ff');
    const value=ext.get(4);
    ext.end();
    if(oid==='551d13'){
      const constraints=sequence(value);
      if(constraints.peek()===1){
        check(hex(constraints.get(1))==='ff');
        ca=true;
        if(constraints.peek()===2)check(constraints.get(2)[0]<128);
      }
      constraints.end();
    }
  }
  return {seen,ca};
}
async function certificate(bytes){
  const cert=sequence(bytes),signed=cert.take(48),alg=cert.take(48),sig=cert.get(3);
  cert.end();
  const oid=reader(alg.body);
  const hash=({ '2a8648ce3d040302':'SHA-256','2a8648ce3d040303':'SHA-384','2a8648ce3d040304':'SHA-512' })[hex(oid.get(6))];
  oid.end();
  const fields=reader(signed.body);
  check(hash&&hex(fields.get(160))==='020102'&&fields.get(2).length>0&&equal(fields.take(48).raw,alg.raw));
  const issuer=fields.get(48),dates=fields.sequence();
  const from=date(dates),until=date(dates);
  check(issuer.length&&from<=until);
  dates.end();
  const subject=fields.get(48),spki=fields.take(48),keyInfo=reader(spki.body),ec=keyInfo.sequence();
  check(subject.length&&hex(ec.get(6))==='2a8648ce3d0201');
  const curve=hex(ec.get(6));
  ec.end();
  check(curve==='2a8648ce3d030107'||curve==='2b81040022');
  const width=curve==='2b81040022'?48:32;
  const bits=keyInfo.get(3);
  check(bits.length===2+2*width&&bits[0]===0&&bits[1]===4);
  keyInfo.end();
  const {seen,ca}=extensions(fields);
  fields.end();
  const key=await crypto.subtle.importKey('spki',spki.raw,{name:'ECDSA',namedCurve:width===48?'P-384':'P-256'},false,['verify']);
  return {issuer,subject,key,width,seen,ca,hash,sig,body:signed.raw,from,until};
}
async function issuedBy(child,parent){
  check(equal(child.issuer,parent.subject));
  check(await crypto.subtle.verify({name:'ECDSA',hash:child.hash},parent.key,signature(child.sig,parent.width),child.body));
}

export async function verifyStoreJWS(value,{phone=false}={}){
  check(typeof value==='string'&&value.length<32768);
  const parts=value.split('.');
  check(parts.length===3);
  const [header,payload,sig]=parts,{alg,x5c,crit,b64}=json(header);
  check(alg==='ES256'&&crit===undefined&&b64===undefined&&Array.isArray(x5c)&&x5c.length===3);
  const root=base64(x5c[2]);
  check(hex(new Uint8Array(await crypto.subtle.digest('SHA-256',root)))===appleG3);
  const chain=await Promise.all([root,base64(x5c[1]),base64(x5c[0])].map(certificate));
  const [anchor,intermediate,leaf]=chain;
  check(anchor.ca&&anchor.width===48&&intermediate.ca&&!leaf.ca&&leaf.width===32);
  // 1.2.840.113635.100.6.2.1 (WWDR) and 1.2.840.113635.100.6.11.1 (App Store).
  check(intermediate.seen.has('2a864886f76364060201')&&leaf.seen.has('2a864886f76364060b01'));
  await issuedBy(intermediate,anchor);
  await issuedBy(leaf,intermediate);
  const raw=unurl(sig);
  check(raw.length===64&&await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},leaf.key,raw,utf8.encode(header+'.'+payload)));
  // Only the authenticated StoreKit proof can supply a historical clock.
  // Live API responses allow clock skew on notBefore, never on expiry.
  const claims=json(payload),at=phone?claims.signedDate:Date.now();
  check(Number.isSafeInteger(at)&&chain.every(c=>c.from<=at+(phone?0:appleClockSkewMs)&&at<=c.until));
  return claims;
}
