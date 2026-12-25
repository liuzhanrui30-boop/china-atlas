export type Receipt={product:string;type:'pass'|'subscription';purchaseToken:string};
export type Offer={
  product:string;name:string;price:string;offerToken:string;
  type:'pass'|'subscription';period?:string;
  introductory?:{price:string;period:string;cycles:number}[];
};
export type PurchaseEvent={status:'purchased'|'pending'|'cancelled'|'unavailable'|'failed';alreadyOwned?:boolean};
export type PlayBilling={
  country?:()=>Promise<string|null>;
  isAvailable:()=>boolean;
  products:(ids:string[])=>Promise<Offer[]>;
  buy:(product:string,offerToken:string,account:string)=>Promise<PurchaseEvent&{purchaseToken?:string}>;
  owned:()=>Promise<Receipt[]>;
  addListener:(event:'purchase',handler:(event:PurchaseEvent)=>void)=>{remove:()=>void};
};
