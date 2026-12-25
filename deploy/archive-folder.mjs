import {realpath,open,readFile,readdir,rename,unlink,lstat} from 'node:fs/promises';
import {isAbsolute,resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

// Flat, private directory. Keys are the same as the private R2 object names.
// No input can select a path, follow a symlink or write into the repository.
export async function archiveFolder(directory){
  if(!isAbsolute(directory))throw Error('Choose an existing private absolute directory outside the repository.');
  const root=await realpath(directory);
  const rel=relative(await realpath(fileURLToPath(new URL('../',import.meta.url))),root);
  if(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep))throw Error('Private copies cannot be stored in the repository.');
  if(!(await lstat(root)).isDirectory())throw Error('Private directory required.');
  function path(name){
    if(!/^(?:copies|erased|ledger)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(name))throw Error('Invalid archive key.');
    return resolve(root,name.replaceAll('/','_'));
  }
  return {
    async put(name,bytes){
      const dest=path(name),temp=dest+'-'+randomUUID()+'.partial';
      const handle=await open(temp,'wx',0o600);
      try{
        try{await handle.writeFile(bytes);await handle.sync()}finally{await handle.close()}
        await rename(temp,dest);
      }catch(error){await unlink(temp).catch(()=>{});throw error}
    },
    async get(name){
      const file=path(name);
      try{
        if(!(await lstat(file)).isFile())throw Error('Expected a private file.');
        return {arrayBuffer:async()=>Uint8Array.from(await readFile(file)).buffer};
      }catch(e){if(e.code==='ENOENT')return null;throw e}
    },
    async list({prefix='',cursor}={}){
      const keys=(await readdir(root)).filter(s=>/^(copies|erased|ledger)_[a-z0-9_-]+$/.test(s))
        .map(s=>s.replaceAll('_','/')).filter(s=>s.startsWith(prefix)&&(!cursor||s>cursor)).sort();
      return {objects:keys.slice(0,500).map(key=>({key})),truncated:keys.length>500,cursor:keys[499]};
    },
    async delete(keys){for(const k of [keys].flat())await unlink(path(k)).catch(e=>{if(e.code!=='ENOENT')throw e})}
  };
}
