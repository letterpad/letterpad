import { randomUUID } from 'node:crypto';

const COVERS_KEY = 'letterpad:homepage-covers:v1';
const LOCK_KEY = 'letterpad:homepage-covers:lock:v1';
function trusted(value, host) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.host === host && !url.username && !url.password) return url;
  } catch { /* Treat invalid provider records as unusable. */ }
}
function referral(value) {
  const url = trusted(value, 'unsplash.com');
  if (!url) return;
  url.searchParams.set('utm_source', 'letterpad');
  url.searchParams.set('utm_medium', 'referral');
  return url.href;
}

/** Author-scoped, draft-only cover selection. Uses the existing public cover ledger. */
export async function assignDraftUnsplashCover({ prisma, redis, authorId, id, query, key, fetchImpl = fetch }) {
  if (typeof id !== 'string' || !id.trim() || id.length > 100 || typeof query !== 'string' || !query.trim() || query.length > 100) throw new TypeError('Provide a draft id and a search query of at most 100 characters.');
  const post = await prisma.post.findFirst({
    where: { id, author_id: authorId, status: 'draft', type: 'post', banned: false },
    select: { id: true, slug: true, cover_image: true, author: { select: { setting: { select: { site_url: true } } } } },
  });
  if (!post) throw new Error('Draft not found.');
  if (post.cover_image?.trim()) throw new Error('Draft already has an authored cover.');
  if (!redis || !key) throw new Error('Unsplash cover service is not configured.');
  const token = randomUUID();
  if (!(await redis.set(LOCK_KEY, token, { nx: true, ex: 120 }))) throw new Error('Cover selection is busy; retry later.');
  try {
    const existing = (await redis.hgetall(COVERS_KEY)) || {};
    if (existing[id]) return existing[id];
    const usedIds = new Set(Object.values(existing).map((photo) => photo.photoId));
    async function request(url) {
      let response;
      try {
        response = await fetchImpl(url, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' }, redirect: 'error', signal: AbortSignal.timeout(15_000) });
      } catch { throw new Error('Unsplash unavailable (network).'); }
      if (!response.ok) throw new Error(`Unsplash unavailable (${response.status}).`);
      try { return await response.json(); } catch { throw new Error('Unsplash returned invalid JSON.'); }
    }
    const search = new URL('https://api.unsplash.com/search/photos');
    search.searchParams.set('query', query.trim());
    search.searchParams.set('orientation', 'landscape');
    search.searchParams.set('per_page', '10');
    const data = await request(search);
    const photo = (Array.isArray(data.results) ? data.results : []).find((p) => {
      const download = trusted(p.links?.download_location, 'api.unsplash.com');
      return /^[\w-]{1,100}$/.test(p.id || '') && !usedIds.has(p.id) && Number.isInteger(p.width) && Number.isInteger(p.height) && p.width >= 1000 && p.height > 0 && p.width >= p.height && trusted(p.urls?.regular, 'images.unsplash.com') && referral(p.user?.links?.html) && referral(p.links?.html) && typeof p.user?.name === 'string' && p.user.name.trim() && download?.pathname === `/photos/${p.id}/download`;
    });
    if (!photo) throw new Error('No suitable unused Unsplash cover found.');
    const site = new URL(post.author?.setting?.site_url);
    if (!['https:', 'http:'].includes(site.protocol) || site.username || site.password) throw new Error('Draft has no valid public site URL.');
    const saved = {
      photoId: photo.id, src: photo.urls.regular, photographer: photo.user.name,
      photographerUrl: referral(photo.user.links.html), photoUrl: referral(photo.links.html),
      query: query.trim(), selectedAt: new Date().toISOString(),
      articleUrl: new URL(`/post/${encodeURIComponent(post.slug)}`, site).href,
    };
    await request(trusted(photo.links.download_location, 'api.unsplash.com'));
    await redis.hset(COVERS_KEY, { [id]: saved });
    const readback = await redis.hget(COVERS_KEY, id);
    if (JSON.stringify(readback) !== JSON.stringify(saved)) throw new Error('Cover save could not be verified; inspect the exact draft before retrying.');
    return saved;
  } finally {
    await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", [LOCK_KEY], [token]);
  }
}
