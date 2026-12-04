const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const missing = new Error('NEXT_NOT_FOUND');
function load(file, data) {
  const code = ts.transpileModule(
    fs.readFileSync(
      path.resolve(__dirname, '../src/app/(others)/preview/[hash]', file),
      'utf8'
    ),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }
  ).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (name) => {
      if (name === 'next/navigation')
        return {
          notFound: () => {
            throw missing;
          },
        };
      if (name === '@/data') return { getPreviewData: async () => data };
      if (name.endsWith('/post'))
        return {
          Post: ({ post }) => React.createElement('article', null, post.html),
        };
      if (name === '@/layouts/Creative')
        return {
          default: () =>
            React.createElement('article', null, 'Creative preview'),
        };
      return require(name);
    },
    module,
    module.exports
  );
  return module.exports;
}
test('post previews render through Node with fresh data and are not indexed', async () => {
  const data = {
    post: {
      __typename: 'Post',
      author: { __typename: 'Author' },
      html: 'Saved draft content',
    },
    settings: { __typename: 'Setting' },
    me: {},
  };
  const page = load('page.tsx', data);
  assert.equal(page.runtime, 'nodejs');
  assert.equal(page.dynamic, 'force-dynamic');
  assert.match(
    renderToStaticMarkup(await page.default({ params: { hash: 'story' } })),
    /Saved draft content/
  );
  const layout = load('layout.tsx', data);
  assert.equal(layout.metadata.robots.index, false);
  assert.equal(layout.dynamic, 'force-dynamic');
});
test('missing preview posts use the framework 404 instead of a soft 200', async () => {
  for (const file of ['page.tsx', 'layout.tsx']) {
    await assert.rejects(
      load(file, null).default({ params: { hash: 'missing' } }),
      (error) => error === missing
    );
  }
});
