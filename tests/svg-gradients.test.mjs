import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import ts from 'typescript';

// Read the installed parser. Importing the native extractor directly would also
// load React Native's processColor into Node.
test('every SVG gradient position is readable by the installed native stop parser', () => {
  const parser = readFileSync('node_modules/react-native-svg/src/lib/extract/extractGradient.ts', 'utf8');
  const match = parser.match(/const percentReg = \/(.+)\/;/);
  assert.ok(match, 'check the installed react-native-svg parser');
  const position = new RegExp(match[1]);
  assert.doesNotMatch('.3', position);
  assert.match('0.3', position);
  assert.match('30%', position);

  let stops = 0;
  for (const path of readdirSync('src', {recursive: true})) {
    if (!/\.tsx$/.test(path)) continue;
    const contents = readFileSync(join('src', path), 'utf8');
    if (!contents.includes('<Stop')) continue;
    const file = ts.createSourceFile(path, contents, ts.ScriptTarget.Latest, true);
    function check(value) {
      if (ts.isJsxExpression(value) || ts.isParenthesizedExpression(value)) return check(value.expression);
      if (ts.isConditionalExpression(value)) {
        check(value.whenTrue);
        return check(value.whenFalse);
      }
      const where = path + ' · ' + value.getText(file);
      // Numbers bypass percentReg. Only strings need a digit before the dot.
      if (ts.isNumericLiteral(value)) return assert.ok(Number.isFinite(+value.text), where);
      assert.ok(ts.isStringLiteralLike(value), 'unexamined gradient expression in ' + where);
      assert.match(value.text, position, where);
    }
    function visit(node) {
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(file);
        if (['Stop', 'LinearGradient', 'RadialGradient'].includes(tag)) {
          if (tag === 'Stop') stops++;
          for (const attr of node.attributes.properties) {
            assert.ok(ts.isJsxAttribute(attr), 'unexamined gradient spread in ' + path);
            if (/^(offset|[xy][12]|[cfr][xy]|r)$/.test(attr.name.getText(file))) check(attr.initializer);
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }
  assert.ok(stops > 20);
});
