import test from 'node:test';
import assert from 'node:assert/strict';
import { assignDraftUnsplashCover } from '../../../apps/admin/src/lib/mcp-unsplash.mjs';

function fixture(overrides = {}) {
  const saved = {};
  const calls = [];
  const photo = { id: 'real-photo', width: 1800, height: 1000, urls: { regular: 'https://images.unsplash.com/photo-real?w=1080&ixid=abc' }, user: { name: 'Photographer', links: { html: 'https://unsplash.com/@photo' } }, links: { html: 'https://unsplash.com/photos/real-photo', download_location: 'https://api.unsplash.com/photos/real-photo/download?ixid=abc' } };
  const prisma = { post: { findFirst: async (args) => { assert.equal(args.where.author_id, 'owner'); assert.equal(args.where.status, 'draft'); return { id: 'draft', slug: 'article', cover_image: '', author: { setting: { site_url: 'https://agentnotes.letterpad.app' } }, ...overrides.post }; } } };
  const redis = { set: async () => 'OK', eval: async () => 1, hgetall: async () => saved, hget: async (_key, id) => saved[id], hset: async (_key, value) => Object.assign(saved, value), ...overrides.redis };
  const fetchImpl = async (url, options) => { calls.push([String(url), options]); if (overrides.failure) return new Response('provider secret detail', { status: 429 }); return Response.json(String(url).includes('/search/photos') ? { results: [photo] } : {}); };
  return { saved, calls, photo, args: { prisma, redis, authorId: 'owner', id: 'draft', query: 'railway', key: 'PRIVATE-FIXTURE', fetchImpl } };
}
test('selects a hotlinked cover with credit and records one selection event', async () => {
  const f = fixture();
  const result = await assignDraftUnsplashCover(f.args);
  assert.equal(result.src, f.photo.urls.regular);
  assert.match(result.photographerUrl, /utm_source=letterpad/);
  assert.equal(f.calls.length, 2);
  assert.equal(new URL(f.calls[1][0]).pathname, '/photos/real-photo/download');
  assert.ok(!JSON.stringify(result).includes('PRIVATE-FIXTURE'));
  assert.deepEqual(f.saved.draft, result);
  assert.deepEqual(await assignDraftUnsplashCover(f.args), result);
  assert.equal(f.calls.length, 2, 'retry reuses the saved selection');
});
test('provider errors are explicit, redacted, and leave the draft without an assignment', async () => {
  const f = fixture({ failure: true });
  await assert.rejects(assignDraftUnsplashCover(f.args), /Unsplash unavailable \(429\)/);
  assert.deepEqual(f.saved, {});
});
test('never follows a provider-supplied foreign download URL', async () => {
  const f = fixture(); f.photo.links.download_location = 'https://evil.example/steal';
  await assert.rejects(assignDraftUnsplashCover(f.args), /No suitable/);
  assert.equal(f.calls.length, 1);
});
test('preserves an authored cover without provider calls', async () => {
  const f = fixture({ post: { cover_image: 'https://example.com/owned.jpg' } });
  await assert.rejects(assignDraftUnsplashCover(f.args), /already has an authored cover/);
  assert.equal(f.calls.length, 0);
});
test('a missing or foreign draft cannot acquire a cover', async () => {
  const f = fixture(); f.args.prisma.post.findFirst = async () => null;
  await assert.rejects(assignDraftUnsplashCover(f.args), /Draft not found/);
  assert.equal(f.calls.length, 0);
});
