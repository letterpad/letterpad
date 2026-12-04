const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function route(access) {
  const observations = { analyticsCalls: 0, selection: null };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/(protected)/api/analytics/route.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mocks = {
    '@google-analytics/data': { BetaAnalyticsDataClient: class { constructor() { observations.analyticsCalls++; } } },
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    '@/lib/prisma': { prisma: {} },
    '@/graphql/context': { getServerSession: async () => ({ user: { id: 'writer', email: 'writer@example.test' } }) },
    '@/lib/publications': {
      PUBLICATION_HEADER: 'x-publication-id',
      publicationCookieValue: () => 'selected-publication',
      resolvePublicationAccess: async (...args) => { observations.selection = args.slice(1); return access; },
      getPublicationSiteUrl: async () => 'https://publication.example',
    },
    './reportQuery': {},
    './types': {},
    '../../../../components/analytics/utils': {},
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => {
    if (!(name in mocks)) throw new Error('Unmocked analytics import: ' + name);
    return mocks[name];
  }, module, module.exports);
  return { GET: module.exports.GET, observations };
}

test('publication analytics rejects writers before accessing the analytics provider', async () => {
  const { GET, observations } = route({ id: 'publication', role: 'writer' });
  const response = await GET(new Request('https://admin.example/api/analytics', { headers: { 'x-publication-id': 'explicit-publication' } }));
  assert.equal(response.status, 403);
  assert.equal(observations.analyticsCalls, 0);
  assert.deepEqual(observations.selection, ['writer', 'explicit-publication', 'selected-publication']);
});

test('publication analytics does not fall back to a personal site after access is denied', async () => {
  const { GET, observations } = route(null);
  assert.equal((await GET(new Request('https://admin.example/api/analytics'))).status, 403);
  assert.equal(observations.analyticsCalls, 0);
});

test('preview publication analytics never contacts Google', async () => {
  const prior = process.env.LETTERPAD_PREVIEW;
  process.env.LETTERPAD_PREVIEW = 'true';
  try {
    const { GET, observations } = route({ id: 'publication', role: 'owner' });
    assert.equal((await GET(new Request('https://admin.example/api/analytics'))).status, 503);
    assert.equal(observations.analyticsCalls, 0);
  } finally {
    if (prior === undefined) delete process.env.LETTERPAD_PREVIEW;
    else process.env.LETTERPAD_PREVIEW = prior;
  }
});
