const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const root = path.resolve(__dirname, "../src/app/(protected)/api/cron/1h");

function loadRoute(relativePath, mocks) {
  const file = path.resolve(root, relativePath);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  const requireStub = (name) => {
    if (name === "letterpad-graphql")
      return {
        MailStatus: { Active: "ACTIVE", Sent: "SENT" },
        PostStatusOptions: { Published: "PUBLISHED" },
      };
    if (name === "next/server")
      return { NextResponse: { json: (body) => Response.json(body) } };
    if (Object.hasOwn(mocks, name)) return mocks[name];
    throw new Error(`Unstubbed import: ${name}`);
  };
  new Function("require", "module", "exports", source)(
    requireStub,
    module,
    module.exports
  );
  return module.exports;
}

function request(authorization) {
  return new Request("https://admin.example.test/api/cron", {
    headers: authorization ? { authorization } : {},
  });
}

function setEnv(values) {
  const prior = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]])
  );
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return () => {
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

test("queue cron scopes subscribers by publication and keeps writer bylines/followers", async (t) => {
  const restore = setEnv({
    LETTERPAD_PREVIEW: undefined,
    CRON_SECRET: "test-secret",
  });
  t.after(restore);
  const queued = [];
  const scopes = [];
  const prisma = {
    publication: {
      findMany: async () => [
        {
          id: "pub-1",
          owner_id: "owner-1",
          name: "Publication",
          slug: "publication",
        },
      ],
    },
    post: {
      findMany: async ({ where }) => {
        scopes.push(["post", where]);
        return [
          {
            id: "post-1",
            title: "Post title",
            slug: "post-title",
            excerpt: "Excerpt",
            sub_title: "Subtitle",
            cover_image: "https://images.test/cover.png",
            author_id: "writer-1",
            author: {
              id: "writer-1",
              name: "Post Writer",
              followers: [{ follower_id: "follower-1" }],
            },
          },
          {
            id: "post-removed",
            title: "Removed writer post",
            slug: "removed-post",
            excerpt: "Excerpt",
            sub_title: "Subtitle",
            cover_image: "",
            author_id: "removed-writer",
            author: {
              id: "removed-writer",
              name: "Removed Writer",
              followers: [],
            },
          },
        ];
      },
    },
    subscriber: {
      findMany: async ({ where }) => {
        scopes.push(["subscriber", where]);
        return [{ id: 21, email: "reader@example.test" }];
      },
    },
    setting: { findFirst: async () => ({ site_title: "Publication brand" }) },
    author: {
      findMany: async () => [
        { id: "follower-1", email: "follower@example.test", name: "Follower" },
      ],
    },
  };
  const publications = {
    publicationResourceWhere: (publication) => ({
      publication_id: publication.id,
    }),
    getPublicationSiteUrl: async () => "https://publication.example",
    getPublicationAccess: async (_db, authorId, publicationId) =>
      authorId === "writer-1" && publicationId === "pub-1"
        ? { id: "pub-1", owner_id: "owner-1", role: "writer" }
        : null,
  };
  const route = loadRoute("queue-subscribers/route.ts", {
    "@/lib/prisma": { prisma },
    "@/lib/redis": {
      queueSubscribeEmails: async (postId, variables) =>
        queued.push({ postId, variables }),
    },
    "@/lib/publications": publications,
  });

  const response = await route.GET(request("Bearer test-secret"));
  assert.equal(response.status, 200);
  assert.deepEqual(scopes, [
    [
      "post",
      { publication_id: "pub-1", status: "PUBLISHED", mail_status: "ACTIVE" },
    ],
    ["subscriber", { publication_id: "pub-1", verified: true }],
  ]);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].postId, "post-1");
  const [subscriber, follower] = queued[0].variables;
  assert.equal(subscriber.author_id, "owner-1");
  assert.equal(subscriber.post_author_id, "writer-1");
  assert.equal(subscriber.author_name, "Post Writer");
  assert.equal(subscriber.site_title, "Publication brand");
  assert.equal(subscriber.link, "https://publication.example/post/post-title");
  assert.equal(follower.author_id, "writer-1");
  assert.equal(follower.follower_name, "Follower");
});

test("cron auth rejects an undefined secret even with a matching-looking header", async (t) => {
  const restore = setEnv({
    LETTERPAD_PREVIEW: undefined,
    CRON_SECRET: undefined,
  });
  t.after(restore);
  let databaseCalls = 0;
  const route = loadRoute("queue-subscribers/route.ts", {
    "@/lib/prisma": {
      prisma: { publication: { findMany: async () => (databaseCalls++, []) } },
    },
    "@/lib/redis": { queueSubscribeEmails: async () => {} },
    "@/lib/publications": {},
  });
  const response = await route.GET(request("Bearer undefined"));
  assert.equal(response.status, 401);
  assert.equal(databaseCalls, 0);
});

test("preview queue cron returns disabled before database or Redis work", async (t) => {
  const restore = setEnv({
    LETTERPAD_PREVIEW: "true",
    CRON_SECRET: "test-secret",
  });
  t.after(restore);
  let calls = 0;
  const route = loadRoute("queue-subscribers/route.ts", {
    "@/lib/prisma": { prisma: new Proxy({}, { get: () => () => calls++ }) },
    "@/lib/redis": { queueSubscribeEmails: async () => calls++ },
    "@/lib/publications": {},
  });
  const response = await route.GET(request("Bearer test-secret"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: false, disabled: true });
  assert.equal(calls, 0);
});

test("mail cron drops pending publication mail when the post writer lost membership", async (t) => {
  const restore = setEnv({
    LETTERPAD_PREVIEW: undefined,
    CRON_SECRET: "test-secret",
  });
  t.after(restore);
  let sent = 0;
  let deletedKeys = [];
  const prisma = {
    post: {
      findMany: async () => [
        {
          id: "post-1",
          author_id: "removed-writer",
          publication_id: "pub-1",
          author: { id: "removed-writer", name: "Writer" },
        },
      ],
      updateMany: async () => ({}),
    },
  };
  const route = loadRoute("mail-subscribers/route.ts", {
    "@/lib/prisma": { prisma },
    "@/lib/publications": { getPublicationAccess: async () => null },
    "@/lib/redis": {
      getQueuedSubscriberEmails: async () => [
        {
          post_id: "post-1",
          publication_id: "pub-1",
          post_author_id: "removed-writer",
          author_id: "owner-1",
          subscriber_id: 7,
          to: "reader@example.test",
          title: "Post",
          excerpt: "Excerpt",
          link: "https://publication.example/post/post",
          author_name: "Writer",
          site_title: "Publication",
          cover_image: "",
          __typename: "Subscribers",
        },
      ],
      delQueuedSubscriberEmails: async (...keys) => (deletedKeys = keys),
      getKeyForEmailSubscription: (id) => `mail:post:${id}`,
    },
    "@/lib/mail": { mail: async () => (sent++, {}) },
    "@/graphql/mail/template": {
      getTemplate: async () => ({
        subject: "New post",
        body: "{{ author_name }}",
      }),
    },
    "@/graphql/mail/templates/base": {
      baseTemplate: "{{ content }}{{ unsubscribe_link }}{{ signature }}",
    },
    "@/graphql/mail/utils": { addLineBreaks: (value) => value },
    "@/graphql/types": { EmailTemplates: { NewPost: "new-post" } },
    "@/shared/getRootUrl": { getRootUrl: () => "https://admin.example.test" },
    "@/shared/token": { getUnsubscribeToken: async () => "token" },
  });

  const response = await route.GET(request("Bearer test-secret"));
  assert.equal(response.status, 200);
  assert.equal(sent, 0);
  assert.deepEqual(deletedKeys, ["mail:post:post-1"]);
});

test("preview mail cron returns disabled before Redis or mail work", async (t) => {
  const restore = setEnv({
    LETTERPAD_PREVIEW: "true",
    CRON_SECRET: "test-secret",
  });
  t.after(restore);
  let calls = 0;
  const route = loadRoute("mail-subscribers/route.ts", {
    "@/lib/prisma": { prisma: new Proxy({}, { get: () => () => calls++ }) },
    "@/lib/publications": {},
    "@/lib/redis": new Proxy({}, { get: () => () => calls++ }),
    "@/lib/mail": { mail: async () => calls++ },
    "@/graphql/mail/template": {},
    "@/graphql/mail/templates/base": {},
    "@/graphql/mail/utils": {},
    "@/graphql/types": {},
    "@/shared/getRootUrl": {},
    "@/shared/token": {},
  });
  const response = await route.GET(request("Bearer test-secret"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: false, disabled: true });
  assert.equal(calls, 0);
});
