// Web uses the tap-to-load browser flow. No native imports on web or iOS.
import type {GoogleResult} from './types';

export function isAvailable(){return false}
export async function signIn(_webClientId:string,_nonce:string):Promise<GoogleResult>{return {status:'unavailable'}}
export async function clear(){}
