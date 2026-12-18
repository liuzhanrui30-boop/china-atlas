const key='china-atlas.signin.tab.v1';
export async function readKey():Promise<string|null>{
  return sessionStorage.getItem(key);
}
export async function storeKey(value?:string){
  if(value)sessionStorage.setItem(key,value);
  else sessionStorage.removeItem(key);
}
