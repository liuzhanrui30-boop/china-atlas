import {readFileSync,readdirSync} from 'node:fs';
import {join,sep} from 'node:path';
import ts from 'typescript';

// Scan the inputs to the app and standalone pages, never a stale export. Keep
// fragments too. A label, mail subject or server reply may be built in parts.
function files(root){
  return readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
    .map(e=>join(e.parentPath,e.name).split(sep).join('/'));
}
const sources=[
  'App.tsx','index.ts','app.json','app.config.js',
  ...files('src').filter(p=>/\.(?:tsx?|js|json)$/.test(p)),
  ...files('server').filter(p=>/\.(?:m?js|json|html)$/.test(p)),
  ...files('modules').filter(p=>p.endsWith('.kt')),
  'sites/china-atlas-cloud/worker.mjs',
  ...files('deploy').filter(p=>/\.(?:html|js)$/.test(p)||/\/(?:store-pages|github-pages|play-art|sign-in-policy)\.mjs$/.test(p)),
  'docs/google-play.md'
].sort();

export function inventory(){
  const rows=[];
  for(const path of sources){
    const source=readFileSync(path,'utf8');
    const add=(value,line=1)=>{
      const text=value.trim();
      if(/[\p{L}\p{N}✨🌟]/u.test(text))rows.push({path,line,text});
    };
    const lineAt=offset=>source.slice(0,offset).split('\n').length;
    function code(body,offset=0){
      const file=ts.createSourceFile(path,body,ts.ScriptTarget.Latest,true,
        path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
      const start=lineAt(offset);
      function visit(node){
        if(ts.isTypeNode(node)||ts.isImportDeclaration(node)||ts.isExportDeclaration(node))return;
        if(ts.isStringLiteralLike(node)||ts.isTemplateLiteralToken(node)||ts.isJsxText(node)){
          const parent=node.parent;
          if(ts.isJsxAttribute(parent)&&/^(?:testID|key|accessibilityRole|role|mode|kind|icon|name|tone|size|type|color)$/.test(parent.name.getText()))return;
          if(ts.isCallExpression(parent)&&parent.expression.getText()==='require')return;
          add(node.text,start+file.getLineAndCharacterOfPosition(node.getStart()).line);
        }
        ts.forEachChild(node,visit);
      }
      visit(file);
    }
    if(path.endsWith('.json')){
      // English is also used as a lookup key in both translation tables.
      const dictionary=/\/(?:zh|venueZh)\.json$/.test(path);
      for(const match of source.matchAll(/"(?:[^"\\]|\\.)*"\s*:?/g)){
        if(!dictionary&&match[0].endsWith(':'))continue;
        add(JSON.parse(match[0].replace(/:$/,'')));
      }
    }else if(path.endsWith('.html')){
      for(const m of source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))code(m[1],m.index+m[0].indexOf('>')+1);
      const markup=source.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,m=>m.replace(/[^\n]/g,' '));
      for(const m of markup.matchAll(/>([^<>]+)<|(?:title|alt|aria-label|placeholder|value|content)="([^"]+)"/gi))
        add(m[1]??m[2],lineAt(m.index));
    }else if(path.endsWith('.md')){
      const listing=source.indexOf('## English');
      if(listing<0)throw Error('Missing store listing');
      for(const m of source.slice(listing).matchAll(/^(?![#*])(.+)$/gm))add(m[1],lineAt(listing+m.index));
    }else if(path.endsWith('.kt')){
      for(const m of source.matchAll(/"([^"\n]+)"/g))add(m[1],lineAt(m.index));
    }else code(source);
  }
  return rows;
}
