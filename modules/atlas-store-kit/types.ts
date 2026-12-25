export type AppleReceipt={transactionId:string;signedTransactionInfo:string};
export type StoreKit={
  country:()=>Promise<string|null>;
  products:(ids:string[])=>Promise<{product:string;name:string;price:string;period?:string;type:'pass'|'subscription'}[]>;
  buy:(product:string,account:string,price:string,period:string)=>Promise<{
    status:'purchased'|'pending'|'cancelled'|'unavailable';transactionId?:string;signedTransactionInfo?:string;
  }>;
  owned:(restore:boolean)=>Promise<AppleReceipt[]>;
  unfinishedPass:(id:string)=>Promise<{product:string;account:string;completed:string}|null>;
  finish:(id:string)=>Promise<void>;
  manage:()=>Promise<void>;
  refunds:(account:string,hashes:string[])=>Promise<{transactionId:string;product:string}[]>;
  refund:(id:string,account:string,hashes:string[])=>Promise<'submitted'|'cancelled'>;
  addListener:(event:'purchase',handler:()=>void)=>{remove:()=>void};
};
