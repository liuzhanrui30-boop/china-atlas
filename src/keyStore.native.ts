import * as SecureStore from 'expo-secure-store';

export const automaticSignIn=true;
const key='china-atlas.signin.v1';
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
const installation='china-atlas.signup.v1';
export const readDevice=()=>SecureStore.getItemAsync(installation,options);
export const storeDevice=(id:string)=>SecureStore.setItemAsync(installation,id,options);
export async function readKey(){
  return SecureStore.getItemAsync(key,options);
}
export async function storeKey(value?:string){
  if(value)await SecureStore.setItemAsync(key,value,options);
  else await SecureStore.deleteItemAsync(key,options);
}
