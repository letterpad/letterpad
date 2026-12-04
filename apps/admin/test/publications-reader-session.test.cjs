const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/requiresSignIn.ts'), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', output)(mod, mod.exports);
const { requiresSignIn } = mod.exports;

test('a reader without publication settings remains signed in regardless of result field order', () => {
  assert.equal(requiresSignIn({ settings: { __typename: 'UnAuthorized' }, stats: { __typename: 'StatsError' }, me: { __typename: 'Author' } }), false);
  assert.equal(requiresSignIn({ me: { __typename: 'Author' }, settings: { __typename: 'UnAuthorized' } }), false);
});

test('publication-only permission failures do not redirect to login', () => {
  assert.equal(requiresSignIn({ settings: { __typename: 'UnAuthorized' } }), false);
  assert.equal(requiresSignIn(undefined), false);
});

test('an unauthenticated account response requires sign-in', () => {
  assert.equal(requiresSignIn({ settings: { __typename: 'UnAuthorized' }, me: { __typename: 'UnAuthorized' } }), true);
});
