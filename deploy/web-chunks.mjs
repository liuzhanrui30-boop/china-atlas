import {createHash} from 'node:crypto';
import {readFile, readdir, unlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import ts from 'typescript';

// Metro puts a module used by any two lazy screens into one shared script.
// Partition whole __d registrations. Never edit a factory, change a module
// number or evaluate the exported code. Reject a different serializer format.
export function registrations(file, source) {
  const ast=ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const unexpected=()=>{throw Error('Unexpected Metro registration in '+file)};
  if(ast.parseDiagnostics.length||!ast.statements.length)unexpected();
  return ast.statements.map(statement=>{
    const call=statement.expression;
    if(!call||!ts.isCallExpression(call)||call.expression.getText(ast)!=='__d'||call.arguments.length!==3)unexpected();
    const [factory,number,table]=call.arguments;
    if(!ts.isFunctionExpression(factory)||!ts.isNumericLiteral(number))unexpected();
    const id=Number(number.text),deps=JSON.parse(table.getText(ast));
    const param=factory.parameters[6]?.name.getText(ast);
    // An import() may itself be in __common, with no URL in paths. Only
    // omit a dependency used exclusively as the async loader's first
    // argument. Any other use (including require) keeps it synchronous.
    const dynamic=new Set(),sync=new Set();
    function inspect(node) {
      if(ts.isElementAccessExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text===param&&
         ts.isNumericLiteral(node.argumentExpression)){
        const key=node.argumentExpression.text,call=node.parent;
        const paths=ts.isCallExpression(call)&&call.arguments[0]===node&&call.arguments[1];
        if(paths&&ts.isPropertyAccessExpression(paths)&&paths.name.text==='paths'&&
           ts.isIdentifier(paths.expression)&&paths.expression.text===param)dynamic.add(key);
        else sync.add(key);
      }
      ts.forEachChild(node,inspect);
    }
    if(param&&deps.paths)inspect(factory);
    const imports=[];
    for(const [key,value] of Object.entries(deps)){
      if(key==='paths')continue;
      if(!Number.isSafeInteger(value))unexpected();
      if(!dynamic.has(key)||sync.has(key))imports.push(value);
    }
    return {id,imports,code:statement.getText(ast)};
  });
}

export function partition(common, roots) {
  const modules=new Map(common.map(m=>[m.id,m]));
  if(modules.size!==common.length)throw Error('Duplicate shared module');
  function closure(entries){
    const result=new Set();
    function visit(id){
      if(result.has(id)||!modules.has(id))return;
      result.add(id);
      for(const dependency of modules.get(id).imports)visit(dependency);
    }
    for(const root of entries){
      visit(root.id);
      root.imports.forEach(visit);
    }
    return result;
  }
  const start=closure(roots.start),plan=closure(roots.plan),city=closure(roots.city);
  const groups={start:[],plan:[],city:[],later:[]};
  for(const m of common){
    const id=m.id;
    const group=start.has(id)||plan.has(id)&&city.has(id)?'start':plan.has(id)?'plan':city.has(id)?'city':'later';
    groups[group].push(m.code);
  }
  return groups;
}

export async function splitShared(directory, original) {
  const names=await readdir(directory);
  async function read(file){return registrations(file,await readFile(join(directory,file),'utf8'))}
  const common=await read(original);
  async function screen(name, exported){
    const files=names.filter(n=>n.startsWith(name+'-')&&n.endsWith('.js'));
    if(files.length===1)return read(files[0]);
    const rows=exported&&common.filter(m=>m.code.includes('.'+exported+'='));
    if(rows?.length===1)return rows;
    throw Error('Missing unique Metro entry for '+name);
  }
  const groups=partition(common,{
    start:[...await screen('App'),...await screen('providerAccess','discoverProviders'),...await screen('discoverMedia')],
    plan:await screen('TripPlanner','Planner'),
    city:[...await screen('CityPage'),...await screen('GuideGallery')],
  });
  const files={};
  for(const [key,lines] of Object.entries(groups)){
    if(!lines.length)throw Error('Empty shared group '+key);
    const body=lines.join('\n'),hash=createHash('sha256').update(body).digest('hex').slice(0,32);
    const file='__'+(key==='start'?'common':key)+'-'+hash+'.js';
    await writeFile(join(directory,file),body);
    files[key]=file;
  }
  // Only the newly generated export is changed. Don't ship a second copy
  // of every definition in the worker's list or in the release archive.
  await unlink(join(directory,original));
  return files;
}

// Emitted after the Metro runtime. A direct navigation can download its
// required scripts alongside the entry. The home still waits for the covers.
export function sharedLoader(root, files) {
  function install(root, files) {
    const pending={};
    function load(key){
      return pending[key]??=new Promise((done,fail)=>{
        const script=document.createElement('script');
        script.src=root+'_expo/static/js/web/'+files[key];
        script.onload=()=>done();
        script.onerror=()=>{delete pending[key];script.remove();fail(Error('offline'))};
        document.head.append(script);
      });
    }
    window.atlasShared=group=>Promise.all(
      (group==='start'?['start']:group==='plan'||group==='city'?['start',group]:Object.keys(files)).map(load));
    const route=location.pathname.slice(root.length).split('/')[0];
    if(route==='plan'||route==='city')window.atlasShared(route).catch(()=>{});
  }
  return '<script>('+install.toString()+')('+JSON.stringify(root)+','+JSON.stringify(files)+')</script>';
}

// A direct page already needs the app and its screen. Let the preload
// scanner start the same classic scripts that Metro and sharedLoader request.
// Only Metro executes App and the city screen, after their dependencies exist.
export function destinationShell(shell,route,entry,files,scripts){
  if(route!=='plan' && route!=='city')return shell;
  const directory=entry.slice(0,entry.lastIndexOf('/')+1);
  const app=scripts.filter(s=>s.startsWith(directory+'App-'));
  const screen=scripts.filter(s=>s.startsWith(directory+(route==='plan'?'TripPlanner':'CityPage')+'-'));
  // TripPlanner may already be registered in __plan. Do not preload any
  // optional gallery or later group on either route.
  if(app.length!==1 || screen.length>1)throw Error('Unexpected destination scripts for '+route);
  const early=[entry,directory+files.start,directory+files[route],...app,...screen];
  if(!early.every(path=>scripts.includes(path)))throw Error('Missing destination script for '+route);
  const links=early.map((path,i)=>'<link rel="preload" as="script"'+(i===0?' fetchpriority="high"':'')+' href="'+path+'">').join('');
  return shell.replace('</title>','</title>'+links);
}
