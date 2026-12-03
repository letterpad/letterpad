const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const file = path.resolve(__dirname, '../src/features/post/article-cover.tsx');
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;
const component = { exports: {} };
new Function('require', 'module', 'exports', code)(
  (name) => (name.endsWith('.css') ? {} : require(name)),
  component,
  component.exports
);
const { ArticleCover } = component.exports;
const credit = {
  photographer: 'A & B',
  photographerUrl:
    'https://unsplash.com/@photographer?utm_source=letterpad&utm_medium=referral',
  source: 'Unsplash',
  sourceUrl:
    'https://unsplash.com/photos/one?utm_source=letterpad&utm_medium=referral',
};

test('the article cover includes linked, escaped attribution inside the cover figure', () => {
  const html = renderToStaticMarkup(
    React.createElement(ArticleCover, {
      src: 'https://images.unsplash.com/photo-one',
      title: 'The article',
      credit,
    })
  );
  assert.match(html, /<figure[^>]*article-cover/);
  assert.match(html, /<img[^>]*alt="The article"/);
  assert.match(html, /<figcaption class="article-cover-credit">/);
  assert.match(html, /A &amp; B/);
  assert.match(
    html,
    /href="https:\/\/unsplash.com\/@photographer\?utm_source=letterpad&amp;utm_medium=referral"/
  );
  assert.match(html, /<\/figcaption><\/figure>$/);
});

test('authored covers without attribution stay plain and missing covers render nothing', () => {
  const html = renderToStaticMarkup(
    React.createElement(ArticleCover, { src: '/own.jpg', title: 'Own cover' })
  );
  assert.match(html, /<img/);
  assert.doesNotMatch(html, /figcaption|Unsplash/);
  assert.equal(
    renderToStaticMarkup(
      React.createElement(ArticleCover, { src: '', title: 'No cover', credit })
    ),
    ''
  );
});
