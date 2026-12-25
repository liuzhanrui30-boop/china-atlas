import assert from 'node:assert/strict';

// Friday in China. The default trip and its Yunnan follow-up both start
// from this calendar, regardless of the operator's date or time zone.
export const browserStart = '2026-12-25T04:00:00Z';
export const reviewStart = '2030-05-06T02:14:00Z';
export const passStart = '2032-04-03T14:45:00Z';

// Shared with Node-only tests, which supply their own clocks. In a browser
// suite the gateway, token issuer and fixtures all read the same Node Date.
export const fixtureNow = () => Date.now();

// Only the Chromium loopback suites allow service workers. Check the actual
// controller after activation, including the document that it controls.
export async function assertWorkerDate(page) {
  const url = await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL);
  const worker = page.context().serviceWorkers().find(item=>item.url()===url);
  assert.ok(worker,'Missing active offline worker');
  const date = () => new Date().toISOString().slice(0,10);
  assert.equal(await page.evaluate(date),date(),'page date');
  assert.equal(await worker.evaluate(date),date(),'offline worker date');
}

// Also serialized into documents and the two loopback service workers.
// Change only the wall clock. Keep native timers, RAF and performance.now().
function installDate(offset) {
  const key = Symbol.for('china-atlas.test.clock');
  if (globalThis[key]) {
    globalThis[key].offset = offset;
    return;
  }
  const state = {offset};
  Object.defineProperty(globalThis,key,{value:state,configurable:true});
  const NativeDate = globalThis.Date;
  const now = () => NativeDate.now() + state.offset;
  globalThis.Date = new Proxy(NativeDate,{
    get(target, property) { return property === 'now' ? now : Reflect.get(target,property); },
    construct(target, args, ctor) { return Reflect.construct(target,args.length ? args : [now()],ctor); },
    apply() { return new NativeDate(now()).toString(); },
  });
}

const systemNow = Date.now;
export function browserClock(start = browserStart) {
  const contexts = new Map();
  let offset;
  function move(when) {
    const stamp = typeof when === 'number' ? when : Date.parse(when);
    if (!Number.isFinite(stamp)) throw Error('Invalid browser clock date');
    offset = stamp - systemNow();
    installDate(offset);
  }
  move(start);

  async function attach(context, options) {
    if (options.javaScriptEnabled === false) return;
    const init = context.addInitScript(installDate,offset);
    contexts.set(context,init);
    context.once('close',()=>{
      contexts.delete(context);
      if (!contexts.size) move(start);
    });
    await init;
  }
  return {
    async page(browser, options = {}) {
      const page = await browser.newPage({timezoneId:'Asia/Shanghai',...options});
      await attach(page.context(),options);
      if (options.javaScriptEnabled !== false) await page.evaluate(installDate,offset);
      return page;
    },
    async context(browser, options = {}) {
      const context = await browser.newContext({timezoneId:'Asia/Shanghai',...options});
      await attach(context,options);
      return context;
    },
    async set(when) {
      move(when);
      await Promise.all([...contexts].map(async ([context,previous])=>{
        // Replace the script for future navigations, including new tabs.
        // Multiple init scripts have no guaranteed execution order.
        await (await previous).dispose();
        const init = context.addInitScript(installDate,offset);
        contexts.set(context,init);
        await init;
        await Promise.all(context.pages().flatMap(page=>page.frames().map(frame=>frame.evaluate(installDate,offset))));
      }));
    },
    worker(source) {
      return Buffer.concat([Buffer.from('('+installDate.toString()+')('+offset+');\n'),source]);
    },
  };
}
