// Count transport calls separately from statements. D1 bills each result of
// a batch, but the batch crosses the binding only once. No SQL or data goes
// into the operational log. Local adapters do not supply billing metadata.
export function copyMeter(binding,before){
  const originals=new WeakMap();
  let calls=0,statements=0,reads=0,writes=0,known=true;
  function record(result){
    const {rows_read,rows_written}=result.meta??{};
    statements++;
    if(Number.isSafeInteger(rows_read)&&Number.isSafeInteger(rows_written)){
      reads+=rows_read;
      writes+=rows_written;
    }else known=false;
    return result;
  }
  async function invoke(fn){
    calls++;
    if(before)await before();
    return fn();
  }
  function wrap(statement){
    const all=async()=>record(await invoke(()=>statement.all()));
    const view={
      bind:(...params)=>wrap(statement.bind(...params)),
      run:async()=>record(await invoke(()=>statement.run())),
      all,first:async()=>(await all()).results[0]??null
    };
    originals.set(view,statement);
    return view;
  }
  return {db:{
    prepare:sql=>wrap(binding.prepare(sql)),
    ...(binding.snapshotSpace?{snapshotSpace:()=>binding.snapshotSpace()}:{}),
    batch:async steps=>(await invoke(()=>binding.batch(steps.map(s=>originals.get(s))))).map(record)
  },stats:()=>({calls,statements,rowsRead:known?reads:null,rowsWritten:known?writes:null})};
}
