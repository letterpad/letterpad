const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const file = path.resolve(
  __dirname,
  '../src/app/(others)/api/article-view/route.ts'
);
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;
const route = { exports: {} };
new Function('require', 'module', 'exports', code)(
  (name) => {
    if (name === '@/lib/utils/url')
      return { getApiRootUrl: () => 'https://letterpad.app/' };
    return require(name);
  },
  route,
  route.exports
);

function request(
  origin = 'https://writer.letterpad.app',
  userAgent = 'Firefox'
) {
  return new Request('http://client:3001/api/article-view', {
    method: 'POST',
    headers: {
      host: 'writer.letterpad.app',
      'x-forwarded-proto': 'https',
      origin,
      'user-agent': userAgent,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ postId: 'story' }),
  });
}
test('the public route accepts its real forwarded origin and forwards only the article ID and host', async () => {
  const originalFetch = global.fetch;
  const secret = process.env.LETTERPAD_SSO_SECRET;
  process.env.LETTERPAD_SSO_SECRET = 'test-only-secret';
  const calls = [];
  global.fetch = async (...args) => {
    calls.push(args);
    return new Response(null, { status: 204 });
  };
  try {
    assert.equal((await route.exports.POST(request())).status, 204);
    assert.equal(calls.length, 1);
    assert.equal(String(calls[0][0]), 'https://letterpad.app/api/article-view');
    assert.deepEqual(JSON.parse(calls[0][1].body), {
      postId: 'story',
      host: 'writer.letterpad.app',
    });
    assert.equal(calls[0][1].headers.Authorization, 'Bearer test-only-secret');
  } finally {
    global.fetch = originalFetch;
    if (secret === undefined) delete process.env.LETTERPAD_SSO_SECRET;
    else process.env.LETTERPAD_SSO_SECRET = secret;
  }
});
test('cross-origin submissions and known crawlers never reach the backend counter', async () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    throw Error('should not forward');
  };
  try {
    assert.equal(
      (await route.exports.POST(request('https://unrelated.example'))).status,
      403
    );
    assert.equal(
      (
        await route.exports.POST(
          request('https://writer.letterpad.app', 'Googlebot')
        )
      ).status,
      204
    );
    assert.equal(calls, 0);
  } finally {
    global.fetch = originalFetch;
  }
});
