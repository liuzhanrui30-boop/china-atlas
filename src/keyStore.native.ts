import * as SecureStore from 'expo-secure-store';

const key='china-atlas.signin.v1';
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
export async function readKey(){
  return SecureStore.getItemAsync(key,options);
}
export async function storeKey(value?:string){
  if(value)await SecureStore.setItemAsync(key,value,options);
  else await SecureStore.deleteItemAsync(key,options);
}
