import {numberText} from './numberText';
import {isCurrency,type MoneyCode,type LocalCurrency} from './money';
import {realBookingDate} from './bookings';
import {looksPrivate} from './privacy';
import type {Band} from './estimate';

export const categories=['food','transport','stay','sight','shopping','other'] as const;
export type Category=typeof categories[number];
// Every amount is in hundredths of a unit. Converted values are snapshots,
// so refreshing reference rates never rewrites an existing expense or split.
export type Expense={
  id:string;date:string;category:Category;title?:string;
  payer:number;members:number[];amount:number;
  original?:{currency:MoneyCode;amount:number;source:string};
};
export type SpendBook={limit?:number;entries:Expense[]};
export type SpendingContext={
  book:SpendBook;currency:LocalCurrency;estimate?:Band;people:number;
  days:{date:string;name:string;local?:LocalCurrency}[];
  commit:(next:SpendBook)=>boolean;
};
export const maxExpenses=240;
export const maxMinor=99999999999;
export const maxTravelers=20;
const amountValid=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=maxMinor;
const idValid=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=1&&n<=maxTravelers;
export function minorUnits(input:string){
  const raw=input.normalize('NFKC').trim().replace(',','.');
  if(!/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw))return;
  const [whole,part='']=raw.split('.');
  const n=Number(whole)*100+Number(part.padEnd(2,'0'));
  return amountValid(n)?n:undefined;
}
export function inputAmount(n:number){
  return String(Math.trunc(n/100))+(n%100?'.'+String(n%100).padStart(2,'0'):'');
}
export function spendText(n:number,zh=false){
  return (n<0?'−':'')+numberText(Math.floor(Math.abs(n)/100),zh)+
    (n%100?'.'+String(Math.abs(n)%100).padStart(2,'0'):'');
}
export function expenseTitle(value:string){
  const s=value.normalize('NFKC').trim();
  return !s||s.length>48||looksPrivate(s)||/(?:[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]|www\.|:\/\/|\S+@\S+\.|(?:\d[ \-]?){9,})/i.test(s)?undefined:s;
}
export function validateExpense(raw:unknown,currency:LocalCurrency):Expense|undefined{
  if(!raw||typeof raw!=='object')return;
  const x=raw as Expense;
  const {id,date,category,payer,members,amount}=x;
  if(typeof id!=='string'||!/^e-[a-z0-9-]{1,48}$/.test(id)||!realBookingDate(date)||!categories.includes(category)||
    !idValid(payer)||!Array.isArray(members)||!members.length||members.length>maxTravelers||
    !members.every(idValid)||new Set(members).size!==members.length||!amountValid(amount))return;
  const title=typeof x.title==='string'?expenseTitle(x.title):undefined;
  if(x.title!==undefined&&!title)return;
  let original:Expense['original'];
  if(x.original!==undefined){
    const o=x.original;
    if(!o||!isCurrency(o.currency)||o.currency===currency||!amountValid(o.amount)||
      (o.source!=='manual'&&o.source!=='entered'&&!realBookingDate(o.source)))return;
    original={amount:o.amount,currency:o.currency,source:o.source};
  }
  return {id,date,category,payer,members:[...members],amount,...(title?{title}:{}),...(original?{original}:{})};
}
export function readBook(input:unknown,currency:LocalCurrency):SpendBook{
  const value=input as SpendBook|undefined;
  const entries:Expense[]=[];
  const ids=new Set<string>();
  if(Array.isArray(value?.entries)){
    for(const raw of value.entries.slice(0,maxExpenses)){
      const e=validateExpense(raw,currency);
      if(e&&!ids.has(e.id)){entries.push(e);ids.add(e.id)}
    }
  }
  return {entries,...(amountValid(value?.limit)?{limit:value.limit}:{})};
}
export function checkedBook(book:SpendBook,currency:LocalCurrency):SpendBook|undefined{
  const clean=readBook(book,currency);
  if(clean.entries.length!==book.entries.length||clean.limit!==book.limit)throw Error('Invalid expenses');
  return clean.limit||clean.entries.length?clean:undefined;
}

export function totals(book:SpendBook,people:number){
  const groups=Object.fromEntries(categories.map(k=>[k,0])) as Record<Category,number>;
  const byDate=new Map<string,number>();
  const members=Array.from({length:maxTravelers},(_,i)=>({id:i+1,paid:0,share:0,net:0}));
  let spent=0;
  const seen=new Set<number>();
  for(const item of book.entries){
    spent+=item.amount;
    groups[item.category]+=item.amount;
    byDate.set(item.date,(byDate.get(item.date)??0)+item.amount);
    members[item.payer-1]!.paid+=item.amount;
    seen.add(item.payer);
    const count=item.members.length;
    const cut=Math.floor(item.amount/count);
    // Distribute indivisible cents, rotating the first recipient per receipt.
    // Reordering or removing other receipts does not alter this calculation.
    const offset=item.id.split('').reduce((n,ch)=>(n*31+ch.charCodeAt(0))%count,0);
    item.members.forEach((id,i)=>{
      seen.add(id);
      members[id-1]!.share+=cut+((i+offset)%count<item.amount%count?1:0);
    });
  }
  const rows=members.filter(row=>row.id<=people||seen.has(row.id));
  for(const row of rows)row.net=row.paid-row.share;
  const largest=(a:{left:number},b:{left:number})=>b.left-a.left;
  const creditors=rows.filter(r=>r.net>0).map(r=>({id:r.id,left:r.net})).sort(largest);
  const debtors=rows.filter(r=>r.net<0).map(r=>({id:r.id,left:-r.net})).sort(largest);
  const transfers:{from:number;to:number;amount:number}[]=[];
  let pay=0,receive=0;
  while(pay<debtors.length&&receive<creditors.length){
    const d=debtors[pay]!,c=creditors[receive]!;
    const amount=Math.min(d.left,c.left);
    transfers.push({from:d.id,to:c.id,amount});
    d.left-=amount;c.left-=amount;
    if(!d.left)pay++;
    if(!c.left)receive++;
  }
  const remaining=book.limit===undefined?undefined:book.limit-spent;
  return {spent,remaining,groups,byDate,rows,transfers};
}
