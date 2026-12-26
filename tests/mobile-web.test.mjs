import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
import {size} from '../src/themeTokens.ts';
import {mobileShell,webManifest} from '../deploy/mobile-web.mjs';
import {buildHelp} from '../deploy/store-pages.mjs';
import {guideHtml} from '../deploy/guide-pages.mjs';
import {publicGuides} from '../deploy/guide-data.mjs';
import {hostingFor} from '../src/hosting.js';
import {moveHTML} from '../deploy/carry.mjs';

const read=path=>readFileSync(path,'utf8');
const host=hostingFor('production'),root=new URL(host.web+'/').pathname;
const viewport=html=>{
  assert.equal(html.match(/name="viewport"/g)?.length,1);
  assert.match(html,/name="viewport"[^>]*width=device-width[^>]*initial-scale=1[^>]*viewport-fit=cover/);
  assert.doesNotMatch(html,/user-scalable=no|maximum-scale=/);
};

test('a single zoomable viewport fits the address bar, and the Home Screen name, icon and offline URL agree',()=>{
  const manifest=webManifest(root);
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.name,'China Atlas');
  assert.equal(manifest.short_name,manifest.name);
  for(const key of ['id','start_url','scope'])assert.equal(manifest[key],root);
  const doc=mobileShell('<head><meta content="width=device-width, maximum-scale=1" name="viewport"></head>',root);
  viewport(doc);
  assert.match(doc,/@supports\(height:100dvh\).*#root\{height:100dvh/);
  assert.match(doc,/apple-mobile-web-app-capable" content="yes"/);
  assert.ok(doc.includes('apple-mobile-web-app-title" content="'+manifest.short_name+'"'));
  assert.ok(doc.includes('rel="apple-touch-icon" href="'+manifest.icons[0].src+'"'));
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes),['192x192','512x512']);
  for(const {src,sizes} of manifest.icons){
    const path=src.slice(root.length),png=readFileSync('assets/'+path);
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),sizes);
    assert.ok(read('deploy/github-pages.mjs').includes("'"+path+"'"));
  }
  const worker=read('deploy/offline-worker.js');
  assert.match(worker,/const shell=core\.slice\(\)/);
  assert.match(worker,/shell\.splice\(page<0\?shell\.length:page,0,root\)/);
  assert.match(worker,/await cache\.addAll\(batch\.map\(request\)\)/);
  assert.ok(read('App.tsx').includes('<SafeAreaProvider initialMetrics={browser && !launch ? webInsets() : undefined}>'));
  assert.ok(read('src/initialApp.web.tsx').includes('<SafeAreaProvider initialMetrics={initialMetrics}>'));
  for(const side of ['top','bottom'])assert.ok(doc.includes('--atlas-'+side+':env(safe-area-inset-'+side+')'));
  assert.match(read('src/Shell.tsx'),/useSafeAreaInsets\(\)/);
  for(const side of ['left','right'])assert.ok(doc.includes('env(safe-area-inset-'+side+')'));
});

test('static forms, both guide languages and the move page account for all four safe areas',t=>{
  const dir=mkdtempSync('safari-test-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildHelp(dir,host);
  const safe=css=>{
    for(const side of ['left','right','top','bottom'])assert.ok(css.includes('env(safe-area-inset-'+side+')'));
  };
  const css=read(join(dir,'help.css'));
  safe(css);
  assert.match(css,/:root\{[^}]*font-size:16px/);
  assert.match(css,/input,button,textarea,select\{[^}]*font-size:max\(1rem,1em\);min-height:44px/);
  const guide=publicGuides()[0];
  for(const lang of ['en','zh']){
    for(const page of ['support','privacy','delete-account'])viewport(read(join(dir,page,lang==='zh'?'zh':'','index.html')));
    const html=guideHtml(guide,lang,host.web,host.web+'/photo.jpg',root+'card.jpg');
    viewport(html);safe(html);
  }
  for(const sender of [false,true]){const page=moveHTML(host,sender);viewport(page);safe(page)}
});

test('every TextInput, including both branches of responsive amount fields, uses at least 16 px',()=>{
  assert.ok(size.body>=16);
  assert.match(read('src/ui.tsx'),/input: \{[^}]*fontSize: type\.body/);
  const fields=[];
  const paths=readdirSync('src',{recursive:true}).filter(file=>file.endsWith('.tsx')).map(file=>join('src',file));
  for(const file of ['App.tsx',...paths]){
    const source=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true);
    function minimum(expr){
      if(ts.isConditionalExpression(expr))return Math.min(minimum(expr.whenTrue),minimum(expr.whenFalse));
      if(ts.isNumericLiteral(expr))return Number(expr.text);
      return size[expr.getText().replace(/^(type|size)\./,'')];
    }
    function visit(n){
      if((ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n))&&n.tagName.getText()==='TextInput'){
        const where=file+':'+(source.getLineAndCharacterOfPosition(n.getStart()).line+1);
        const style=n.attributes.properties.find(a=>a.name?.text==='style')?.initializer;
        assert.ok(style,where);
        const values=[];
        function inspect(child){
          if(ts.isPropertyAssignment(child)&&child.name.getText()==='fontSize')values.push(minimum(child.initializer));
          ts.forEachChild(child,inspect);
        }
        inspect(style);
        if(!values.length&&style.getText().includes('common.input'))values.push(size.body);
        assert.ok(values.length&&values.every(value=>value>=16),where);
        fields.push(where);
      }
      ts.forEachChild(n,visit);
    }
    visit(source);
  }
  // The closed tab now reuses Translator. Only the redundant tools search disappeared.
  assert.equal(fields.length,45);
  for(const name of ['AIPlanner','Translator']){
    assert.equal(fields.filter(where=>where.startsWith(join('src',name+'.tsx')+':')).length,1,name);
  }
});
