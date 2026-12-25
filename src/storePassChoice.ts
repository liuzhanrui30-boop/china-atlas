import {read,removeKeys,write} from './storage';

// The private iOS database is excluded from backups. This saves a preference,
// never a receipt or a grant. StoreKit may return a transaction hours later.
const key=(account:string,product:string)=>'pending-pass:'+account.toLowerCase()+':'+product;
export function chooseStart(account:string,product:string,startDate?:string){
  const id=key(account,product);
  if(startDate)write(id,startDate);
  else removeKeys([id]);
}
export function unfinishedStart(item:{account:string;product:string;completed:string}){
  const date=read(key(item.account,item.product));
  if(!date||!/^\d{4}-\d\d-\d\d$/.test(date))return;
  const china=new Date(Number(item.completed)+8*3600000);
  if(Number.isFinite(china.getTime())&&date>china.toISOString().slice(0,10))return date;
}
