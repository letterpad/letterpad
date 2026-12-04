const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(
  path.resolve(__dirname, '../lib/utils/url.ts'),
  'utf8'
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;
const urlModule = { exports: {} };
new Function('module', 'exports', compiled)(urlModule, urlModule.exports);
const { getPublicationPostUrl } = urlModule.exports;

test('canonical post URLs use publication identity and normalize path separators', () => {
  assert.equal(
    getPublicationPostUrl('https://publication.example/blog/', '/hello-world'),
    'https://publication.example/blog/hello-world'
  );
});

test('canonical post URLs preserve the relative route when no site URL is available', () => {
  assert.equal(getPublicationPostUrl(undefined, 'hello-world'), 'hello-world');
});

test('canonical post URLs normalize a missing GraphQL slug to the site root', () => {
  assert.equal(
    getPublicationPostUrl('https://publication.example/blog', null),
    'https://publication.example/blog/'
  );
  assert.equal(getPublicationPostUrl(undefined, null), '/');
});
