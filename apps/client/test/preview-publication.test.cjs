const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(
  path.resolve(__dirname, '../lib/utils/previewPublication.ts'),
  'utf8'
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;
const sourceModule = { exports: {} };
new Function('module', 'exports', compiled)(sourceModule, sourceModule.exports);
const { getClientIdentifierToken, getPreviewPublicationSelection } =
  sourceModule.exports;

function loadMiddleware() {
  const middlewarePath = path.resolve(__dirname, '../src/middleware.ts');
  const middlewareSource = ts.transpileModule(
    fs.readFileSync(middlewarePath, 'utf8'),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
      },
    }
  ).outputText;
  const middlewareModule = { exports: {} };
  const cookieWrites = [];
  const requireStub = (name) => {
    if (name === 'next/server')
      return {
        NextResponse: {
          redirect: (url) => ({
            kind: 'redirect',
            url: String(url),
            cookies: { set: (...args) => cookieWrites.push(args) },
          }),
          rewrite: (url) => ({ kind: 'rewrite', url: String(url) }),
        },
      };
    if (name === 'ui/dist/server.mjs')
      return { isInMaintenanceModeEnabled: async () => false };
    if (name === '../lib/utils/previewPublication') return sourceModule.exports;
    throw new Error(`Unstubbed middleware import: ${name}`);
  };
  new Function('require', 'module', 'exports', middlewareSource)(
    requireStub,
    middlewareModule,
    middlewareModule.exports
  );
  return { ...middlewareModule.exports, cookieWrites };
}

test('preview selection accepts a safe publication id and removes it from the URL', () => {
  const selection = getPreviewPublicationSelection(
    true,
    'https://preview-client.example.test/post/story?publication=pub_Ab-123&view=full'
  );
  assert.equal(selection.publicationId, 'pub_Ab-123');
  assert.equal(
    selection.redirectUrl.toString(),
    'https://preview-client.example.test/post/story?view=full'
  );
});

test('preview selection strips invalid or repeated publication parameters without selecting an id', () => {
  for (const search of [
    'publication=bad%2Fid',
    'publication=valid-id&publication=other-id',
  ]) {
    const selection = getPreviewPublicationSelection(
      true,
      `https://preview-client.example.test/?${search}&keep=1`
    );
    assert.equal(selection.publicationId, null);
    assert.equal(selection.redirectUrl.searchParams.has('publication'), false);
    assert.equal(selection.redirectUrl.searchParams.get('keep'), '1');
  }
});

test('normal client hosts ignore publication query parameters and preview cookies', () => {
  assert.equal(
    getPreviewPublicationSelection(
      false,
      'https://client.example.test/?publication=pub-1'
    ),
    null
  );
  assert.equal(
    getClientIdentifierToken(false, 'pub-1', 'legacy-client-token'),
    'legacy-client-token'
  );
});

test('preview client uses only a valid selected-publication cookie token', () => {
  assert.equal(
    getClientIdentifierToken(true, 'pub-1', 'preview-owner'),
    'pub-1'
  );
  assert.equal(
    getClientIdentifierToken(true, 'unsafe/id', 'preview-owner'),
    'preview-owner'
  );
});

test('middleware sets an HttpOnly preview cookie and redirects after valid selection', async (t) => {
  const previous = process.env.LETTERPAD_PREVIEW;
  process.env.LETTERPAD_PREVIEW = 'true';
  t.after(() => {
    if (previous === undefined) delete process.env.LETTERPAD_PREVIEW;
    else process.env.LETTERPAD_PREVIEW = previous;
  });

  const { middleware, cookieWrites } = loadMiddleware();
  const requestUrl =
    'https://preview-client.example.test/?publication=pub-1&x=1';
  const response = await middleware({
    url: requestUrl,
    nextUrl: new URL(requestUrl),
    headers: new Headers({ host: 'preview-client.example.test' }),
  });
  assert.equal(response.kind, 'redirect');
  assert.equal(response.url, 'https://preview-client.example.test/?x=1');
  assert.equal(cookieWrites.length, 1);
  assert.equal(cookieWrites[0][0], 'letterpad_preview_publication');
  assert.equal(cookieWrites[0][1], 'pub-1');
  assert.equal(cookieWrites[0][2].httpOnly, true);
  assert.equal(cookieWrites[0][2].sameSite, 'lax');
});

test('middleware leaves normal hosts on the existing rewrite path without setting preview state', async (t) => {
  const previous = process.env.LETTERPAD_PREVIEW;
  delete process.env.LETTERPAD_PREVIEW;
  t.after(() => {
    if (previous === undefined) delete process.env.LETTERPAD_PREVIEW;
    else process.env.LETTERPAD_PREVIEW = previous;
  });

  const { middleware, cookieWrites } = loadMiddleware();
  const requestUrl = 'https://client.example.test/?publication=pub-1';
  const response = await middleware({
    url: requestUrl,
    nextUrl: new URL(requestUrl),
    headers: new Headers({ host: 'client.example.test' }),
  });
  assert.equal(response.kind, 'rewrite');
  assert.equal(cookieWrites.length, 0);
});
