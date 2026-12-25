import {createRequire} from 'node:module';
import {dirname,extname,resolve,sep} from 'node:path';
import {readdirSync,readFileSync,realpathSync,statSync} from 'node:fs';

const require=createRequire(import.meta.url);
const esbuild=require(require.resolve('esbuild',{paths:[require.resolve('tsx')]}));

// These two standalone web bundles use only repository sources and installed
// modules. Resolve from the importer, without walking the user's home directory.
export async function bundle(contents,options) {
  const root=realpathSync(process.cwd())+sep;
  const local={
    name:'atlas-local',
    setup(build){
      build.onResolve({filter:/.*/},({path,importer})=>{
        if(path==='node:crypto'&&options.external?.includes(path))return {path,external:true};
        const folder=importer?dirname(importer):root;
        const base=resolve(folder,path);
        const file=path.startsWith('.')?[base,base+'.ts',base+'.js',base+'.mjs'].find(f=>statSync(f,{throwIfNoEntry:false})?.isFile())
          :require.resolve(path,{paths:[folder]});
        if(!file||!realpathSync(file).startsWith(root))throw Error('Expected local module '+path);
        return {path:file,namespace:'local'};
      });
      build.onLoad({filter:/.*/,namespace:'local'},({path})=>{
        let contents=readFileSync(path,'utf8');
        if(path===resolve('server/knowledge.mjs')){
          // esbuild does not expand dynamic glob imports in plugin namespaces.
          const loaders=readdirSync('src/sightGuides').filter(f=>/^[a-z]+\.json$/.test(f))
            .map(f=>f.slice(0,-5)+":()=>import('../src/sightGuides/"+f+"')").join(',');
          contents=contents.replace("import('../src/sightGuides/'+city+'.json',{with:{type:'json'}})","({"+loaders+"})[city]()");
        }
        return {contents,loader:({'.ts':'ts','.json':'json'})[extname(path)]??'js'};
      });
    },
  };
  const result=await esbuild.build({
    stdin:{contents,resolveDir:process.cwd()},plugins:[local],tsconfigRaw:{},
    bundle:true,platform:'browser',target:'es2022',minify:true,write:false,...options,
  });
  return result.outputFiles[0].contents;
}
