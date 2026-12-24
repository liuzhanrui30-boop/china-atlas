const key='china-atlas.signin.tab.v1';
const installation='china-atlas:signup-device';
export async function readDevice(){return localStorage.getItem(installation)}
export async function storeDevice(id:string){localStorage.setItem(installation,id)}
export async function readKey():Promise<string|null>{
  return sessionStorage.getItem(key);
}
export async function storeKey(value?:string){
  if(value)sessionStorage.setItem(key,value);
  else sessionStorage.removeItem(key);
}
