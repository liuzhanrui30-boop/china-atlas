import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

// Look at a single opening tag at a time. A neighbouring control's ARIA
// attribute cannot expose this control's state to React Native Web.
test('checkboxes, switches and radios expose aria-checked, and selections and disclosures reach the web',()=>{
  const missing=[];
  for(const file of readdirSync('src',{recursive:true})){
    if(!/\.[jt]sx?$/.test(file))continue;
    const path='src/'+file,text=readFileSync(path,'utf8');
    if(!/accessibilityState|accessibilityRole|\brole\s*=/.test(text))continue;
    const source=ts.createSourceFile(path,text,ts.ScriptTarget.Latest);
    function check(tag){
      const props=new Map(tag.attributes.properties.filter(ts.isJsxAttribute).map(p=>[p.name.text,p.initializer]));
      const role=props.get('role')??props.get('accessibilityRole');
      const required=new Set();
      function roles(node){
        if(ts.isStringLiteralLike(node)&&['checkbox','switch','radio'].includes(node.text))required.add('aria-checked');
        ts.forEachChild(node,roles);
      }
      if(role)roles(role);
      function states(node){
        if(ts.isObjectLiteralExpression(node))for(const prop of node.properties){
          if(prop.name?.text==='checked')required.add('aria-checked');
          if(prop.name?.text==='expanded')required.add('aria-expanded');
          if(prop.name?.text==='selected')required.add(role?.text==='button'?'aria-pressed':'aria-selected');
        }
        ts.forEachChild(node,states);
      }
      const state=props.get('accessibilityState');
      if(state)states(state);
      for(const key of required)if(!props.get(key)){
        const {line}=source.getLineAndCharacterOfPosition(tag.getStart(source));
        missing.push(path+':'+(line+1)+' missing '+key);
      }
    }
    function visit(node){
      if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node))check(node);
      ts.forEachChild(node,visit);
    }
    visit(source);
  }
  assert.deepEqual(missing,[]);
});
