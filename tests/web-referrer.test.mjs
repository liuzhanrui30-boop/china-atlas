import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

const read=file=>readFileSync(file,'utf8');
function load(file,bindings={},window){
  const {outputText}=ts.transpileModule(read(file),{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
  }});
  const api={};
  compileFunction(outputText,['exports','require','window'])(api,id=>bindings[id]??{},window);
  return api;
}

test('app fetches suppress the document referrer, including injected weather and report requests',()=>{
  const paths=readdirSync('src',{recursive:true}).filter(path=>/\.tsx?$/.test(path)).map(path=>'src/'+path);
  for(const path of ['App.tsx','index.ts',...paths]){
    const text=read(path);
    if(path.endsWith('.tsx'))assert.doesNotMatch(text,/\bLinking\.openURL\(/,path+' should use openLink');
    if(!/\bfetch\b/.test(text))continue;
    const file=ts.createSourceFile(path,text,ts.ScriptTarget.Latest);
    const calls=new Set(['fetch','window.fetch','globalThis.fetch']);
    function visit(node){
      if((ts.isParameter(node)||ts.isVariableDeclaration(node))&&node.initializer?.getText(file)==='fetch'){
        calls.add(node.name.getText(file));
      }
      if(ts.isCallExpression(node)&&calls.has(node.expression.getText(file))){
        const init=node.arguments[1];
        const policy=init&&ts.isObjectLiteralExpression(init)&&init.properties.find(p=>p.name?.getText(file)==='referrerPolicy');
        assert.equal(policy?.initializer?.text,'no-referrer',path+' at '+node.getStart(file));
      }
      ts.forEachChild(node,visit);
    }
    visit(file);
  }
});

test('web links suppress the opener and referrer, while a phone number opens the dialer',async()=>{
  const calls=[],window={location:{href:'https://atlas.example/assistant/?invite=private'},open:(...args)=>calls.push(args)};
  const {openLink}=load('src/externalLink.web.ts',{},window);
  await openLink('https://maps.example/route');
  await openLink('tel:120');
  assert.deepEqual(calls,[['https://maps.example/route','_blank','noopener,noreferrer']]);
  assert.equal(window.location.href,'tel:120');
});

test('web photo loads and video range requests use a no-referrer context',()=>{
  let lang='en';
  const {GalleryPhoto,Film}=load('src/Journals.tsx',{
    'react/jsx-runtime':jsx,'react-native':{Platform:{OS:'web'}},'./language':{useLanguage:()=>lang},
    './ui':{radius:{small:10},palette:{}},'./cityPhotos':{photoCredits:[],cityPhotos:{}},
  },{location:{origin:'https://app.example'}});
  assert.equal(Film({media:'https://app.example/media/film'}).type,Film({media:1}).type);
  for(const url of ['https://atlas.example/public/media/photo','https://upload.wikimedia.org/thumb/example.jpg']){
    const photo=GalleryPhoto({source:url});
    assert.equal(photo.type,'img');
    assert.equal(photo.props.referrerPolicy,'no-referrer');
    assert.equal(photo.props.src,url);
  }
  for(lang of ['en','zh']){
    const media='https://atlas.example/public/media/film';
    const player=Film({media});
    const {type,props}=player.type(player.props);
    assert.equal(type,'iframe');
    assert.equal(props.title,lang==='en'?'Video':'视频');
    assert.equal(props.sandbox,'');
    assert.equal(props.referrerPolicy,'no-referrer');
    assert.match(props.srcDoc,/<meta name="referrer" content="no-referrer"><video controls/);
    assert.ok(props.srcDoc.includes('src="'+media+'"'));
    assert.doesNotMatch(props.srcDoc,/<script/i);
  }
});

test('only the local invitation preview HTML switches policy, never its admin or worker',async t=>{
  const dir=resolve('dist/g1/referrer-preview');
  for(const folder of ['assets/assets','_expo/static/js/web'])mkdirSync(resolve(dir,folder),{recursive:true});
  writeFileSync(resolve(dir,'index.html'),'<html><body></body></html>');
  const invite=crypto.randomUUID().replaceAll('-','');
  t.mock.property(process,'env',{ATLAS_PREVIEW_DIR:dir,ATLAS_PREVIEW_INVITE:invite});
  const {previewAccess,servePreview}=await import('../server/preview.mjs');
  const req={method:'GET',headers:{cookie:'atlas_invite='+invite}};
  for(const path of ['/assistant/','/offline-worker.js','/offline-register.js']){
    const url=new URL(path,'https://preview.example');
    const headers=new Headers();
    const res={setHeader:(k,v)=>headers.set(k,v),end(){}};
    assert.ok(previewAccess(req,res,url));
    assert.equal(headers.get('Referrer-Policy'),'no-referrer');
    assert.ok(await servePreview(req,res,url));
    assert.equal(headers.get('Referrer-Policy'),path.endsWith('.js')?'no-referrer':'strict-origin-when-cross-origin');
    assert.equal(headers.has('Cross-Origin-Opener-Policy'),false);
  }
  assert.match(read('server/admin.html'),/<meta name="referrer" content="no-referrer">/);
});
