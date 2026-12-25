import {uuid} from 'expo';

export const nonce=()=>uuid.v4().replace(/-/g,'');
export const matchKey=(value:string)=>uuid.v5(value,uuid.namespace.url);
