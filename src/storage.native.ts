import {storageChanged} from './storageEvents';
import {Platform} from 'react-native';
import {defaultDatabaseDirectory,openDatabaseSync} from 'expo-sqlite';
import {localDatabase,tripDatabase} from './localDatabase';

let storage:ReturnType<typeof localDatabase>|undefined;
function db(){
  if(!storage){
    const android=Platform.OS==='android';
    const connection=openDatabaseSync('china-atlas.db',{useNewConnection:android});
    try{
      storage=localDatabase(connection,android?defaultDatabaseDirectory+'/'+tripDatabase:undefined);
    }catch(error){
      connection.closeSync();
      throw error;
    }
  }
  return storage;
}

export function read(key:string){return db().read(key)}
export function write(key:string,value:string){db().write(key,value);storageChanged(key)}
export function removeKeys(keys:string[]){db().removeKeys(keys);keys.forEach(storageChanged)}
