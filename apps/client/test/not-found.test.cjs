const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Render the real server components, stubbing only their external services and
// unrelated client providers. No production database or credentials are needed.
const root = path.resolve(__dirname, '..');
const missing = new Error('NEXT_NOT_FOUND');
const site = {
  me: { name: 'Test Writer', username: 'test-writer' },
  settings: {
    site_title: 'Test Blog',
    site_url: 'https://test.letterpad.app',
    design: {},
  },
};
function load(relative, data, options = {}) {
  const file = path.resolve(root, relative);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const pass = ({ children }) => children;
  const stub = () => null;
  const requireStub = (name) => {
    if (name === 'react' || name.startsWith('react/')) return require(name);
    if (name.endsWith('.css')) return {};
    if (name === 'classnames') return (...args) => args.join(' ');
    if (name === 'next/navigation')
      return {
        notFound() {
          throw missing;
        },
      };
    if (name === 'next/headers')
      return {
        cookies: () => ({ get: () => undefined }),
        headers: () =>
          new Map([
            ['host', 'test.letterpad.app'],
            ['x-forwarded-proto', 'https'],
          ]),
      };
    if (name === 'next/script') return stub;
    if (name === 'ui/dist/server.mjs')
      return { isInMaintenanceModeEnabled: async () => false };
    if (name === 'ui/dist/isomorphic.mjs') return { Image: stub };
    if (name === '@/data' || name.endsWith('/data'))
      return {
        getAuthorAndSettingsData: async () => {
          if (options.tenantError) throw options.tenantError;
          return data;
        },
        getData: async () => (options.postsFailed ? undefined : data),
      };
    if (name.endsWith('/fonts'))
      return { fonts: { heading: {}, code: {}, paragraph: {} } };
    if (name.endsWith('/google-analytics')) return { GoogleAnalytics: stub };
    if (name.endsWith('/footer'))
      return {
        Footer: () =>
          React.createElement('footer', { id: 'site-footer' }, 'Blog footer'),
      };
    if (name.endsWith('/navbar'))
      return {
        Navbar: () => React.createElement('nav', null, 'Blog navigation'),
      };
    if (name.endsWith('/SessionProvider')) return { SessionProvider: pass };
    if (name === './ClientThemeProvider') return { ClientThemeProvider: pass };
    if (name === './_css') return { Css: stub };
    if (name === '@/components/Scripts') return { HeadMeta: stub };
    if (name === './not-found') return { default: stub, __esModule: true };
    // Home imports that are not reached when the site is missing.
    if (
      name.includes('infinite-list') ||
      name.includes('structured-data') ||
      name.includes('/utils/url') ||
      name.endsWith('/section') ||
      name.endsWith('/themes')
    )
      return {};
    throw new Error(`Unstubbed import: ${name}`);
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', source)(
    requireStub,
    module,
    module.exports
  );
  return module.exports;
}

test('an unknown site keeps a complete document shell around the route 404', async () => {
  const { default: Layout } = load('src/app/layout.tsx', null);
  const html = renderToStaticMarkup(
    await Layout({
      children: React.createElement('p', null, 'Route not found'),
    })
  );
  assert.match(html, /<html[^>]*lang="en"/);
  assert.match(html, /<body/);
  assert.match(html, /Route not found/);
  assert.match(html, /<footer/);
  assert.match(html, /href="https:\/\/letterpad.app"/);
});

test('an unknown homepage triggers the framework 404, not a soft 200', async () => {
  const { default: Home } = load('src/app/page.tsx', null);
  await assert.rejects(
    () => Home(),
    (error) => error === missing
  );
});

test('unknown nested routes trigger the framework 404 rather than rendering nothing', async () => {
  const { default: Layout } = load('src/app/(others)/layout.tsx', null);
  await assert.rejects(
    () => Layout({ children: 'child' }),
    (error) => error === missing
  );
});

test('missing sites explain what happened without a dead return-to-site link', async () => {
  const { default: NotFound } = load('src/app/not-found.tsx', null);
  const html = renderToStaticMarkup(await NotFound());
  assert.match(html, /Site not found/);
  assert.match(html, /href="https:\/\/letterpad.app"/);
  assert.doesNotMatch(html, /href="\/"/);
  assert.match(html, /<h1/);
});

test('missing pages offer a safe relative link back to the existing blog', async () => {
  const { default: NotFound } = load('src/app/not-found.tsx', site);
  const html = renderToStaticMarkup(await NotFound());
  assert.match(html, /Page not found/);
  assert.match(html, /href="\/"/);
  assert.match(html, /Back to Test Blog/);
});

test('the blog content grows so short error pages leave the footer at the bottom', async () => {
  const { default: Layout } = load('src/app/layout.tsx', site);
  const html = renderToStaticMarkup(await Layout({ children: 'Short page' }));
  assert.match(html, /<main[^>]*class="[^"]*flex-1/);
  assert.match(html, /<main[^>]*class="[^"]*flex-col/);
  assert.match(html, /site-footer/);
});

test('a post-list outage does not hide an existing nested page behind a 404', async () => {
  const { default: Layout } = load('src/app/(others)/layout.tsx', site, {
    postsFailed: true,
  });
  const html = renderToStaticMarkup(
    await Layout({ children: 'Existing page' })
  );
  assert.match(html, /Existing page/);
  assert.match(html, /Blog navigation/);
});

test('a homepage post-list outage is a server error, not a false 404', async () => {
  const { default: Home } = load('src/app/page.tsx', site, {
    postsFailed: true,
  });
  await assert.rejects(
    () => Home(),
    (error) => error !== missing && /load/i.test(error.message)
  );
});

test('the SDK does not log credentials when an error-page request fails', async (t) => {
  const credential = 'test-only-private-credential';
  const messages = [];
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Transport unavailable');
  });
  t.mock.method(console, 'log', (...args) => messages.push(args));
  const { createRequester } = load('../../packages/sdk/src/requester.ts', null);
  await createRequester({
    letterpadServer: {
      url: 'https://example.invalid/graphql',
      token: credential,
      host: 'example.invalid',
    },
  })('query { me { id } }', {});
  assert.ok(messages.length > 0);
  assert.ok(
    !JSON.stringify(messages).includes(credential),
    'request diagnostics must not contain the server credential'
  );
});

test('the 404 still renders a recovery link if its optional tenant lookup fails', async () => {
  const { default: NotFound } = load('src/app/not-found.tsx', site, {
    tenantError: new Error('Backend unavailable'),
  });
  const html = renderToStaticMarkup(await NotFound());
  assert.match(html, /Page not found/);
  assert.match(html, /href="https:\/\/letterpad.app"/);
  assert.doesNotMatch(html, /Site not found|couldn&#x27;t find a blog/);
});
