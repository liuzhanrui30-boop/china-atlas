import assert from 'node:assert/strict';

// Observe the browser's real entropy without changing what the app receives.
// A hex-shaped account or device identifier alone must never pass this check.
export async function watchRequestIds(page){
  await page.addInitScript(()=>{
    const generated=new Map();
    const fill=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=bytes=>{
      const result=fill(bytes);
      if(bytes instanceof Uint8Array&&bytes.length===16){
        const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
        generated.set(hex,Date.now());
      }
      return result;
    };
    window.__atlasMintedId=id=>{
      const [time,hex]=id.split('.');
      const elapsed=generated.get(hex)-Number(time);
      return elapsed>=0&&elapsed<1000;
    };
  });
  const seen=new Set();
  return async id=>{
    assert.ok(typeof id==='string'&&/^\d{13}\.[0-9a-f]{32}$/.test(id),'Expected milliseconds and 16 lowercase hex-encoded bytes');
    assert.ok(await page.evaluate(value=>window.__atlasMintedId(value),id),'Expected only browser time and fresh Web Crypto bytes');
    const hex=id.slice(14);
    assert.ok(!seen.has(hex),'New operations must use different random bytes');
    seen.add(hex);
  };
}
