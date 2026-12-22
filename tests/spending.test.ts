import {test} from 'node:test';
import assert from 'node:assert/strict';
import {categories,checkedBook,inputAmount,maxExpenses,maxMinor,minorUnits,readBook,spendText,totals,validateExpense,type Expense} from '../src/spending';

const sample:Expense={id:'e-one',amount:1253,date:'2031-08-01',category:'transport',title:'Airport taxi',members:[1,2],payer:1};
test('cash entry works on different keypads and never quietly drops digits',()=>{
  for(const [s,n] of [['12,53',1253],['０．０５',5],['.2',20],['1253',125300],[' 8. ',800],['999999999.99',maxMinor]] as const){
    assert.equal(minorUnits(s),n);assert.equal(minorUnits(inputAmount(n)),n);
  }
  for(const invalid of ['.','1,000','-2','2.572','1e4','00','9007199254740991','12 00','0.00','5.2.1'])assert.equal(minorUnits(invalid),undefined);
  assert.equal(spendText(100000),'1,000');assert.equal(spendText(-1030),'−10.30');
});

test('malformed or duplicate entries cannot poison the local record',()=>{
  for(const edit of [{amount:-1},{amount:1.5},{amount:NaN},{amount:Infinity},{amount:maxMinor+1},{payer:0},{payer:21},
    {members:[]},{members:[1,2,1]},{members:['1',2]},{members:[-1]},{title:'https://example.com'},{title:'A12345678'},
    {date:'2027-02-29'},{category:'__proto__'},{id:'bad'},{original:{currency:'CNY',amount:50,source:'manual'}},
    {original:{currency:'USD',amount:100,source:'anything'}}]){
    assert.equal(validateExpense({...sample,...edit},'CNY'),undefined);
  }
  assert.deepEqual(readBook({limit:NaN,entries:[null,{...sample,private:'discard'},sample]},'CNY'),{entries:[sample]});
  assert.deepEqual(readBook('oops','CNY'),{entries:[]});
  assert.throws(()=>checkedBook({entries:[sample,sample]},'CNY'));
  assert.throws(()=>checkedBook({entries:[],limit:0},'CNY'));
  const entry={...sample,original:{currency:'EUR' as const,amount:157,source:'2026-12-21'}};
  assert.deepEqual(checkedBook({entries:[entry]},'CNY'),{entries:[entry]});
});

test('every cent is accounted for across 1–20 people, arbitrary subsets and changing groups',()=>{
  let seed=97;
  const pick=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let n=1;n<=20;n++){
    const entries:Expense[]=Array.from({length:maxExpenses},(_,i)=>{
      const payer=pick(n)+1;
      const ids=Array.from({length:n},(_,i)=>i+1).filter(()=>pick(5)>1);
      return {...sample,id:'e-'+i,category:categories[pick(categories.length)]!,amount:i===0?maxMinor:pick(100000)+1,
        date:'2031-08-0'+(1+pick(8)),members:ids.length?ids:[payer],payer};
    });
    const book={limit:1024,entries};
    assert.deepEqual(checkedBook(book,'CNY'),book);
    const {groups,byDate,spent,rows,remaining,transfers}=totals(book,n);
    const sum=entries.reduce((s,x)=>s+x.amount,0);
    assert.ok(Number.isSafeInteger(sum));assert.equal(spent,sum);assert.equal(remaining,1024-sum);
    assert.equal([...byDate.values()].reduce((a,b)=>a+b,0),sum);
    assert.equal(Object.values(groups).reduce((a,b)=>a+b,0),sum);
    assert.equal(rows.reduce((s,r)=>s+r.paid,0),sum);
    assert.equal(rows.reduce((s,r)=>s+r.share,0),sum);
    const balance=rows.map(r=>r.net);
    assert.ok(transfers.length<n);
    for(const move of transfers){
      assert.ok(move.amount>0&&move.from!==move.to);
      balance[move.from-1]!+=move.amount;
      balance[move.to-1]!-=move.amount;
    }
    assert.ok(balance.every(n=>n===0));
    assert.deepEqual(totals({entries:entries.toReversed()},n).rows,rows);
    assert.deepEqual(totals(book,1).transfers,transfers);
    assert.throws(()=>checkedBook({entries:[...entries,{...sample,id:'e-extra'}]},'CNY'));
  }
});

test('one cent shared by twenty people never creates a false repayment',()=>{
  const x={...sample,amount:1,members:Array.from({length:20},(_,i)=>i+1)};
  const result=totals({entries:[x]},20);
  assert.equal(result.rows.filter(r=>r.share===1).length,1);
  assert.equal(result.rows.filter(r=>r.share===0).length,19);
  assert.ok(result.transfers.length<=1);
});
