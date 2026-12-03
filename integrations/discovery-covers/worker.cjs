/* Daily Unsplash cover selection. Run inside the existing admin container. */
const { randomUUID, createHash } = require("node:crypto");

const COVERS_KEY = "letterpad:homepage-covers:v1";
const LOCK_KEY = "letterpad:homepage-covers:lock:v1";
const FAILURES_KEY = "letterpad:homepage-cover-misses:v1";

// Prefer concrete visual search terms to long titles. No model or image generation.
const searches = [
  [/\b(rice|jasmine|sushi)\b/i, "cooked rice"],
  [/\b(trivia|stamina|endurance)\b/i, "hourglass"],
  [/\b(dota|esports|gaming|games?)\b/i, "esports gaming"],
  [/\b(warehouse|freight|shipment|cartons?)\b/i, "warehouse packages"],
  [/\b(video|clip|filming)\b/i, "video production"],
  [
    /\b(transfer|custody)\b.*\b(material|research|laboratory)\b/i,
    "laboratory samples",
  ],
  [/\b(certificates?|peptide|laboratory|chemistry)\b/i, "laboratory research"],
  [/\b(sqlite|database|server)\b/i, "computer server"],
  [
    /\b(split|tasks?|planning)\b.*\b(job|work|ai|parts?)\b/i,
    "project planning",
  ],
  [
    /\b(github|code|software|node\.?js|programming|developer)\b/i,
    "software development",
  ],
  [
    /\b(ai|artificial intelligence|agents?)\b/i,
    "artificial intelligence technology",
  ],
  [/\b(photography|camera|lens)\b/i, "photography camera"],
  [/\b(travel|journey|hiking|adventure)\b/i, "travel landscape"],
  [/\b(cooking|recipes?|food|baking)\b/i, "food cooking"],
  [/\b(music|concert|cinema|culture)\b/i, "arts culture"],
];
const stopWords = new Set(
  "a an the and or but for to from of in on at by with without is are was were be been being have has had it its this that these those how what when why which who should could would can do does did we you your our their they them one two three good better best large small part parts time things check write keeping enough just not than about into out up down over under after before through using use used guide tips story post article today new latest".split(
    " ",
  ),
);

function searchQuery(post) {
  const title = post.title || "";
  const match = searches.find(([pattern]) => pattern.test(title));
  if (match) return match[1];
  const words = title.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const keywords = [
    ...new Set(words.filter((word) => word.length > 2 && !stopWords.has(word))),
  ];
  if (keywords.length) return keywords.slice(0, 3).join(" ");
  const context = (post.sub_title || post.excerpt || "").slice(0, 1000);
  return searches.find(([pattern]) => pattern.test(context))?.[1];
}

function httpsUrl(value, host) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      url.hostname === host &&
      !url.username &&
      !url.password
    )
      return url;
  } catch {
    /* Invalid API records are ignored. */
  }
}

function referral(value) {
  const url = httpsUrl(value, "unsplash.com");
  if (!url) return;
  url.searchParams.set("utm_source", "letterpad");
  url.searchParams.set("utm_medium", "referral");
  return url.href;
}

function selectPhoto(rows, query, usedIds, postId) {
  const terms = query.toLowerCase().split(/\s+/);
  const candidates = rows.filter((photo) => {
    const download = httpsUrl(
      photo.links?.download_location,
      "api.unsplash.com",
    );
    return (
      typeof photo.id === "string" &&
      !usedIds.has(photo.id) &&
      photo.width >= 1000 &&
      photo.width >= photo.height &&
      httpsUrl(photo.urls?.regular, "images.unsplash.com") &&
      referral(photo.user?.links?.html) &&
      referral(photo.links?.html) &&
      download &&
      /^\/photos\/[\w-]+\/download$/.test(download.pathname)
    );
  });
  const rank = (photo) => {
    const text =
      `${photo.description || ""} ${photo.alt_description || ""} ${(photo.tags || []).map((tag) => tag.title || "").join(" ")}`.toLowerCase();
    return terms.reduce(
      (score, term) => score + (text.includes(term) ? 1 : 0),
      0,
    );
  };
  candidates.sort((a, b) => rank(b) - rank(a));
  if (!candidates.length) return;
  const best = rank(candidates[0]);
  // Only vary between equally relevant results, never pick an unrelated result
  // merely to produce a different picture.
  const relevant = candidates
    .filter((photo) => rank(photo) === best)
    .slice(0, 6);
  const hash = createHash("sha256").update(postId).digest().readUInt32BE();
  return relevant[hash % relevant.length];
}

function hasArticleImage(html, load) {
  const $ = load((html || "").slice(0, 250_000));
  return $("img[src]")
    .toArray()
    .some((image) => {
      const element = $(image);
      if (element.attr("aria-hidden") === "true") return false;
      const src = element.attr("src") || "";
      if (!/^(https?:\/\/|\/[^/])/i.test(src)) return false;
      return ["width", "height"].every((dimension) => {
        const size = Number.parseFloat(element.attr(dimension) || "");
        return !Number.isFinite(size) || size >= 240;
      });
    });
}

async function run({
  prisma,
  redis,
  load,
  fetchImpl = fetch,
  origin = "http://127.0.0.1:3000",
  publicOrigin = "https://letterpad.app",
  batchSize = 12,
  dryRun = false,
  postIds,
}) {
  const token = randomUUID();
  if (!dryRun && !(await redis.set(LOCK_KEY, token, { nx: true, ex: 600 })))
    return { skipped: "already running" };
  const counts = {
    assigned: 0,
    existing: 0,
    authored: 0,
    deferred: 0,
    failed: 0,
    requests: 0,
  };
  try {
    const [existing, misses, reviews, posts] = await Promise.all([
      redis.hgetall(COVERS_KEY),
      redis.hgetall(FAILURES_KEY),
      redis.hgetall("letterpad:homepage-reviews:v1"),
      prisma.post.findMany({
        where: {
          ...(postIds?.length ? { id: { in: postIds } } : {}),
          status: "published",
          type: "post",
          banned: false,
          exclude_from_home: false,
          publishedAt: { lte: new Date() },
          slug: { not: "" },
          html: { not: "" },
          NOT: [{ title: "" }, { title: "Coming Soon" }],
        },
        select: {
          id: true,
          title: true,
          slug: true,
          excerpt: true,
          sub_title: true,
          html: true,
          cover_image: true,
          author: {
            select: { username: true, setting: { select: { site_url: true } } },
          },
        },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
        take: 200,
      }),
    ]);
    const assignments = existing || {};
    const usedIds = new Set(
      Object.values(assignments).map((photo) => photo.photoId),
    );
    // Include Unsplash photos authors already chose in the visible supply.
    const usedImages = new Set(
      posts
        .filter((post) => post.cover_image)
        .map((post) => {
          try {
            return new URL(post.cover_image).pathname;
          } catch {
            return post.cover_image;
          }
        }),
    );
    for (const saved of Object.values(assignments)) {
      try {
        usedImages.add(new URL(saved.src).pathname);
      } catch {
        /* Ignore obsolete cache records. */
      }
    }
    const plans = [];
    let attempted = 0;
    async function request(url) {
      counts.requests++;
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      });
      if (!response.ok)
        throw new Error(`Unsplash request failed (${response.status})`);
      return response.json();
    }
    for (const post of posts) {
      if (assignments[post.id]) {
        counts.existing++;
        continue;
      }
      if (reviews?.[post.id] && reviews[post.id].status !== "approved") {
        counts.deferred++;
        continue;
      }
      const authoredCover =
        post.cover_image?.trim() &&
        !/\/blog-images\/ai-generated-homepage\//i.test(post.cover_image);
      if (authoredCover || hasArticleImage(post.html, load)) {
        counts.authored++;
        continue;
      }
      const miss = misses?.[post.id];
      if (
        miss?.title === post.title &&
        Date.now() - Date.parse(miss.checkedAt) < 7 * 86400_000
      ) {
        counts.deferred++;
        continue;
      }
      const query = searchQuery(post);
      if (!query || !post.author) {
        counts.deferred++;
        continue;
      }
      if (attempted++ >= batchSize) break;
      if (dryRun) {
        plans.push({ id: post.id, title: post.title, query });
        continue;
      }
      try {
        const searchUrl = new URL("/api/unsplash", origin);
        searchUrl.searchParams.set("query", query);
        searchUrl.searchParams.set("page", "1");
        const data = await request(searchUrl);
        if (data.error || !Array.isArray(data.rows))
          throw new Error("Unsplash search unavailable");
        const rows = data.rows.filter((photo) => {
          const image = httpsUrl(photo.urls?.regular, "images.unsplash.com");
          return image && !usedImages.has(image.pathname);
        });
        const photo = selectPhoto(rows, query, usedIds, post.id);
        if (!photo) {
          await redis.hset(FAILURES_KEY, {
            [post.id]: {
              title: post.title,
              checkedAt: new Date().toISOString(),
            },
          });
          counts.deferred++;
          continue;
        }
        // Record exactly one selection event, never an event for each page view.
        const downloadUrl = new URL("/api/unsplash", origin);
        downloadUrl.searchParams.set(
          "downloadLocation",
          photo.links.download_location,
        );
        await request(downloadUrl);
        const site =
          post.author.setting?.site_url ||
          `https://${post.author.username}.${new URL(publicOrigin).host}`;
        const base = /^https?:\/\//i.test(site) ? site : `https://${site}`;
        const saved = {
          photoId: photo.id,
          src: photo.urls.regular,
          photographer: photo.user.name || photo.user.username,
          photographerUrl: referral(photo.user.links.html),
          photoUrl: referral(photo.links.html),
          query,
          selectedAt: new Date().toISOString(),
          articleUrl: new URL(`/post/${encodeURIComponent(post.slug)}`, base)
            .href,
        };
        await redis.hset(COVERS_KEY, { [post.id]: saved });
        assignments[post.id] = saved;
        usedIds.add(photo.id);
        usedImages.add(new URL(saved.src).pathname);
        counts.assigned++;
        console.log(
          JSON.stringify({
            event: "cover-selected",
            postId: post.id,
            query,
            photoId: photo.id,
          }),
        );
      } catch (error) {
        counts.failed++;
        // Stop on provider failure rather than consuming the hourly API budget.
        console.error(
          JSON.stringify({
            event: "cover-selection-failed",
            postId: post.id,
            message: error.message,
          }),
        );
        break;
      }
    }
    return dryRun ? { ...counts, plans } : counts;
  } finally {
    if (!dryRun)
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        [LOCK_KEY],
        [token],
      );
  }
}

module.exports = {
  run,
  searchQuery,
  selectPhoto,
  hasArticleImage,
  COVERS_KEY,
  LOCK_KEY,
};

if (require.main === module || module.id === "[stdin]") {
  const { PrismaClient } = require("@prisma/client");
  const { Redis } = require("@upstash/redis");
  const { load } = require("cheerio");
  const prisma = new PrismaClient();
  if (
    !process.env.REDIS_URL ||
    !process.env.UPSTASH_REDIS_TOKEN ||
    !process.env.UNSPLASH_CLIENT_ID
  ) {
    console.error("Unsplash cover service is not configured");
    process.exitCode = 1;
  } else {
    const redis = new Redis({
      url: process.env.REDIS_URL,
      token: process.env.UPSTASH_REDIS_TOKEN,
    });
    run({
      prisma,
      redis,
      load,
      dryRun: process.argv.includes("--dry-run"),
      postIds: process.env.LETTERPAD_COVER_POST_IDS?.split(",").filter(Boolean),
      origin: process.env.LETTERPAD_COVER_API_ORIGIN || "http://127.0.0.1:3000",
      batchSize: Math.min(
        20,
        Math.max(1, Number(process.env.LETTERPAD_COVER_BATCH_SIZE) || 12),
      ),
    })
      .then((result) => {
        console.log(JSON.stringify(result));
        if (result.failed) process.exitCode = 1;
      })
      .catch((error) => {
        console.error(
          JSON.stringify({
            event: "cover-service-failed",
            message: error.message,
          }),
        );
        process.exitCode = 1;
      })
      .finally(() => prisma.$disconnect());
  }
}
