import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import React from 'react';
import ts from 'typescript';

const {outputText} = ts.transpileModule(readFileSync('src/UnsentDrafts.tsx', 'utf8'), {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX},
});
function view(saved, lang = 'en') {
  const result = {}, state = [];
  let index;
  const bindings = {
    react: {useState(initial) {
      const i = index++;
      if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
      return [state[i], value => { state[i] = value; }];
    }},
    'react-native': {View: 'View'}, './ui': {T: 'Text', Button: 'Button', common: {}},
    './language': {useLanguage: () => lang},
    './storage': {read(key) { assert.equal(key, 'specialist-requests-v1'); return saved; }},
  };
  compileFunction(outputText, ['exports', 'require', 'fetch'])(result,
    id => bindings[id] ?? createRequire(import.meta.url)(id), () => assert.fail('drafts must stay local'));
  return () => { index = 0; return result.UnsentDrafts(); };
}
function content(el) {
  if (Array.isArray(el)) return el.flatMap(content);
  if (React.isValidElement(el)) return content(el.props.children);
  return typeof el === 'string' ? [el] : [];
}

test('settings show no draft entry for new users and never discard unreadable drafts', () => {
  assert.match(readFileSync('App.tsx', 'utf8'), /<Sheet title="Account and settings"[^]*?<UnsentDrafts \/>/);
  for (const saved of [null, '[]']) assert.equal(view(saved)(), null);
  for (const saved of ['{', '[{}]']) {
    const render = view(saved);
    render().props.children[0].props.onPress();
    assert.ok(content(render()).includes('Couldn’t read this unsent draft.'));
  }
});

for (const lang of ['en', 'zh']) test(lang + ' legacy trip questions and feedback are private, unsent and read-only', () => {
  const render = view(JSON.stringify([
    {kind: 'planning', id: 'local-old', details: 'Where to go?', route: 'Beijing → Shanghai', email: 'a@example.org'},
    {kind: 'feedback', details: 'Good map', email: '', route: ''},
  ]), lang);
  const hidden = [lang === 'en' ? 'Unsent drafts' : '未发送的草稿'];
  assert.deepEqual(content(render()), hidden);
  render().props.children[0].props.onPress();
  assert.deepEqual(content(render()).slice(1), [
    lang === 'en' ? 'These drafts stayed on this device. No one received them.' : '草稿只保存在本机，未发送给任何人。',
    lang === 'en' ? 'Trip question' : '行程咨询', 'Beijing → Shanghai', 'Where to go?', 'a@example.org',
    lang === 'en' ? 'Feedback' : '反馈', 'Good map',
  ]);
  render().props.children[0].props.onPress();
  assert.deepEqual(content(render()), hidden);
});
