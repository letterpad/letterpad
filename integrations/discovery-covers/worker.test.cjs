const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("cheerio");
const {
  run,
  searchQuery,
  selectPhoto,
  hasArticleImage,
  COVERS_KEY,
  LOCK_KEY,
} = require("./worker.cjs");

function photo(id) {
  return {
    id,
    width: 2400,
    height: 1600,
    description: "software development laptop",
    urls: { regular: `https://images.unsplash.com/photo-${id}?ixid=track` },
    user: {
      name: `Photographer ${id}`,
      links: { html: `https://unsplash.com/@${id}` },
    },
    links: {
      html: `https://unsplash.com/photos/${id}`,
      download_location: `https://api.unsplash.com/photos/${id}/download?ixid=track`,
    },
  };
}

function fixture() {
  const hashes = {};
  const calls = [];
  const posts = ["first", "second"].map((id) => ({
    id,
    title: "GitHub software development",
    slug: id,
    html: "<p>A substantial article.</p>",
    cover_image: "",
    author: { username: "writer", setting: null },
  }));
  const prisma = { post: { findMany: async () => posts } };
  const redis = {
    set: async () => "OK",
    hgetall: async (key) => hashes[key] || null,
    hset: async (key, values) => {
      hashes[key] = { ...hashes[key], ...values };
    },
    eval: async () => 1,
  };
  const fetchImpl = async (url) => {
    calls.push(new URL(url));
    return {
      ok: true,
      json: async () =>
        new URL(url).searchParams.has("downloadLocation")
          ? {}
          : { rows: [photo("a"), photo("b")] },
    };
  };
  return { hashes, calls, posts, prisma, redis, fetchImpl, load };
}

test("assigns distinct photos, persists credits, records each choice once and is idempotent", async () => {
  const context = fixture();
  const result = await run(context);
  assert.equal(result.assigned, 2);
  const saved = Object.values(context.hashes[COVERS_KEY]);
  assert.equal(new Set(saved.map((item) => item.photoId)).size, 2);
  assert.equal(
    context.calls.filter((url) => url.searchParams.has("downloadLocation"))
      .length,
    2,
  );
  assert.match(saved[0].photographerUrl, /utm_source=letterpad/);
  assert.equal(saved[0].articleUrl, "https://writer.letterpad.app/post/first");
  const repeated = await run(context);
  assert.equal(repeated.existing, 2);
  assert.equal(repeated.requests, 0);
  assert.equal(context.calls.length, 4);
});

test("skips author's covers, useful article images, and excluded stories without changing posts", async () => {
  const context = fixture();
  context.posts[0].cover_image = "https://author.example/cover.jpg";
  context.posts[1].html =
    '<img src="https://author.example/article.jpg" width="1200" height="800">';
  context.posts.push({ ...context.posts[0], id: "excluded", cover_image: "" });
  context.hashes["letterpad:homepage-reviews:v1"] = {
    excluded: { status: "excluded" },
  };
  const snapshot = JSON.stringify(context.posts);
  const result = await run(context);
  assert.equal(result.authored, 2);
  assert.equal(result.assigned, 0);
  assert.equal(context.calls.length, 0);
  assert.equal(JSON.stringify(context.posts), snapshot);
});

test("replaces only recognized legacy generated homepage covers in the cache", async () => {
  const context = fixture();
  context.posts[0].cover_image =
    "https://res.cloudinary.com/site/image/upload/blog-images/ai-generated-homepage/old.jpg";
  context.posts[1].cover_image = "https://author.example/chosen-cover.jpg";
  const snapshot = JSON.stringify(context.posts);
  const result = await run(context);
  assert.equal(result.assigned, 1);
  assert.equal(result.authored, 1);
  assert.equal(context.hashes[COVERS_KEY].first.photoId, "a");
  assert.equal(JSON.stringify(context.posts), snapshot);
});

test("does not persist or track a photo when its selection request fails", async () => {
  const context = fixture();
  context.fetchImpl = async (url) => ({
    ok: !new URL(url).searchParams.has("downloadLocation"),
    status: 429,
    json: async () => ({ rows: [photo("a")] }),
  });
  const result = await run(context);
  assert.equal(result.failed, 1);
  assert.equal(context.hashes[COVERS_KEY], undefined);
});

test("uses a lock and makes dry runs read-only", async () => {
  const context = fixture();
  context.redis.set = async (key) => {
    assert.equal(key, LOCK_KEY);
    return null;
  };
  assert.deepEqual(await run(context), { skipped: "already running" });
  const result = await run({ ...context, dryRun: true });
  assert.equal(result.plans.length, 2);
  assert.equal(context.calls.length, 0);
  assert.deepEqual(context.hashes, {});
});

test("backs off empty results and does not request the same missing search every day", async () => {
  const context = fixture();
  context.fetchImpl = async () => ({
    ok: true,
    json: async () => ({ rows: [] }),
  });
  assert.equal((await run(context)).requests, 2);
  assert.equal((await run(context)).requests, 0);
});

test("rejects unsafe photo records and download URLs", () => {
  const valid = photo("a");
  assert.equal(
    selectPhoto(
      [
        {
          ...valid,
          links: {
            ...valid.links,
            download_location: "https://evil.example/steal",
          },
        },
      ],
      "software",
      new Set(),
      "id",
    ),
    undefined,
  );
  assert.equal(
    selectPhoto([valid], "software", new Set(["a"]), "id"),
    undefined,
  );
});

test("chooses concrete search terms and skips icons in article HTML", () => {
  assert.equal(
    searchQuery({ title: "Node.js SQLite stable" }),
    "computer server",
  );
  assert.equal(
    searchQuery({
      title:
        "How to split a large job so an AI tool can finish one part at a time",
    }),
    "project planning",
  );
  assert.equal(
    searchQuery({ title: "Write a Transfer Record for Shared Material" }),
    "laboratory samples",
  );
  assert.equal(
    hasArticleImage(
      '<img src="https://tracker.example" width="1" height="1">',
      load,
    ),
    false,
  );
  assert.equal(
    hasArticleImage('<img src="/large.jpg" width="1200">', load),
    true,
  );
});
