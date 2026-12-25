import assert from 'node:assert/strict';

// Observe the browser's real entropy without changing what the app receives.
// A hex-shaped account or device identifier alone must never pass this check.
export async function watchRequestIds(page){
  await page.addInitScript(()=>{
    const generated=new Set();
    const fill=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=bytes=>{
      const result=fill(bytes);
      if(bytes instanceof Uint8Array&&bytes.length===16){
        const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
        generated.add(hex);
      }
      return result;
    };
    window.__atlasMintedId=id=>generated.delete(id);
  });
  const seen=new Set();
  return async id=>{
    assert.ok(typeof id==='string'&&/^[0-9a-f]{32}$/.test(id),'Expected only 16 lowercase hex-encoded bytes');
    assert.ok(!seen.has(id),'New operations must use different random bytes');
    assert.ok(await page.evaluate(value=>window.__atlasMintedId(value),id),'Expected fresh Web Crypto bytes');
    seen.add(id);
  };
}
