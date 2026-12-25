import {requireNativeModule} from 'expo';
import {openDatabaseSync} from 'expo-sqlite';
import {localDatabase,tripDatabase} from './localDatabase';
import {storageChanged} from './storageEvents';

let storage:ReturnType<typeof localDatabase>|undefined;
function db(){
  if(storage)return storage;
  // The legacy database stays at its original path. Do not write there if
  // exclusion failed, or silently create a second library on a failed move.
  const trips=requireNativeModule<{prepare:()=>string}>('AtlasBackup').prepare();
  const connection=openDatabaseSync('china-atlas.db',{useNewConnection:true});
  try{
    storage=localDatabase(connection,trips+'/'+tripDatabase);
    return storage;
  }catch(error){
    connection.closeSync();
    throw error;
  }
}

export function read(key:string){return db().read(key)}
export function write(key:string,value:string){db().write(key,value);storageChanged(key)}
export function removeKeys(keys:string[]){db().removeKeys(keys);keys.forEach(storageChanged)}
