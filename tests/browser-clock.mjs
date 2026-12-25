import assert from 'node:assert/strict';
import {AsyncLocalStorage} from 'node:async_hooks';
import {pathToFileURL} from 'node:url';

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
  // Node selects the current scenario. Each document or worker gets a number.
  const now = () => NativeDate.now() + (typeof state.offset==='function' ? state.offset() : state.offset);
  globalThis.Date = new Proxy(NativeDate,{
    get(target, property) { return property === 'now' ? now : Reflect.get(target,property); },
    construct(target, args, ctor) { return Reflect.construct(target,args.length ? args : [now()],ctor); },
    apply() { return new NativeDate(now()).toString(); },
  });
}

const systemNow = Date.now;
function offsetFor(when) {
  const stamp = typeof when === 'number' ? when : Date.parse(when);
  if (!Number.isFinite(stamp)) throw Error('Invalid browser clock date');
  return stamp - systemNow();
}

export function browserClock(start = browserStart, entryUrl) {
  // Some suites also export helpers. Only their command-line entry point
  // should install a clock, never a unit test or another suite importing them.
  if (entryUrl && (!process.argv[1] || pathToFileURL(process.argv[1]).href!==entryUrl)) return;
  // Devices within one scenario share all date changes. Independent runs
  // (e.g. parallel region widths) need their own Node date and context list.
  const runs = new AsyncLocalStorage();
  const fresh = () => ({contexts:new Map(),offset:offsetFor(start)});
  const shared = fresh();
  const current = () => runs.getStore() ?? shared;
  installDate(()=>current().offset);

  async function attach(context, options) {
    if (options.javaScriptEnabled === false) return;
    const run = current();
    const {contexts,offset} = run;
    const init = context.addInitScript(installDate,offset);
    contexts.set(context,init);
    context.once('close',()=>{
      contexts.delete(context);
      if (!contexts.size) run.offset = offsetFor(start);
    });
    await init;
  }
  return {
    isolated(task) {
      return runs.run(fresh(),task);
    },
    snapshotClock(db) {
      // SQLite's native 'now' ignores JS Date. Only override the two-argument
      // clock used by the lease and its triggers on the disposable database.
      const run = current();
      db.function('strftime',(format,value)=>{
        assert.equal(format,'%s');
        assert.equal(value,'now');
        return String(Math.floor((systemNow()+run.offset)/1000));
      });
    },
    async page(browser, options = {}) {
      const page = await browser.newPage({timezoneId:'Asia/Shanghai',...options});
      await attach(page.context(),options);
      if (options.javaScriptEnabled !== false) await page.evaluate(installDate,current().offset);
      return page;
    },
    async context(browser, options = {}) {
      const context = await browser.newContext({timezoneId:'Asia/Shanghai',...options});
      await attach(context,options);
      return context;
    },
    async set(when) {
      const run = current();
      run.offset = offsetFor(when);
      const {contexts,offset} = run;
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
      return Buffer.concat([Buffer.from('('+installDate.toString()+')('+current().offset+');\n'),source]);
    },
  };
}
