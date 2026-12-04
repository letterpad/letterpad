const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const admin = path.resolve(__dirname, "..");

function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(admin, relativePath);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  const requireStub = (name) => {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    if (name === "./publications")
      return loadTs("src/lib/publications.ts", {
        "@/shared/getRootUrl": { getRootUrl: () => "https://letterpad.app" },
      }).exports;
    if (name === "@/lib/publication-interactions")
      return loadTs("src/lib/publication-interactions.ts").exports;
    if (name === "@/lib/publications")
      return loadTs("src/lib/publications.ts", {
        "@/shared/getRootUrl": { getRootUrl: () => "https://letterpad.app" },
      }).exports;
    throw new Error(`Unstubbed import in ${relativePath}: ${name}`);
  };
  new Function("require", "module", "exports", output)(
    requireStub,
    module,
    module.exports
  );
  return { exports: module.exports };
}

function commentResolver(overrides = {}) {
  return loadTs("src/graphql/resolvers/comment.ts", {
    "letterpad-graphql": {},
    "@/lib/publication-interactions": loadTs(
      "src/lib/publication-interactions.ts"
    ).exports,
    "./utils/dbTypeCheck": { convertNotificationMetaIn: (value) => value },
    ...overrides,
  }).exports.default;
}

function postResolver(overrides = {}) {
  const empty = {};
  return loadTs("src/graphql/resolvers/post.ts", {
    "graphql-fields-list": { fieldsMap: () => ({}) },
    "letterpad-graphql": {},
    "./publication": { resolvePostPublication: async () => null },
    "@/components/error": { report: { error: () => {} } },
    "@/lib/publication-interactions": loadTs(
      "src/lib/publication-interactions.ts"
    ).exports,
    "@/utils/slug": { createPathWithPrefix: (slug) => slug },
    "./utils/dbTypeCheck": { convertNotificationMetaIn: (value) => value },
    "./utils/getPostCover": { getPostCover: async () => null },
    "../services/post": {
      createPost: empty,
      getAuthorFromPost: empty,
      getPost: empty,
      getPosts: empty,
      getTagsFromPost: empty,
      updatePost: empty,
    },
    "../services/post/getLetterpadFeaturedPosts": {
      getLetterpadFeaturedPosts: empty,
    },
    "../services/post/getLetterpadLatestPost": {
      getLetterpadLatestPost: empty,
    },
    "../services/post/getLetterpadLatestPosts": {
      getLetterpadLatestPosts: empty,
    },
    "../services/post/getLetterpadTrendingPosts": {
      getLetterpadTrendingPosts: empty,
    },
    "../services/post/getRelatedPosts": { getRelatedPosts: empty },
    "../services/stats": { getStats: empty },
    "../utils/imageAttributs": { setResponsiveImages: (value) => value },
    ...overrides,
  }).exports.default;
}

function authorResolver(overrides = {}) {
  return loadTs("src/graphql/resolvers/author.ts", {
    "letterpad-graphql": {
      PostStatusOptions: { Published: "published" },
      PostTypes: { Post: "post" },
    },
    "@/shared/getRootUrl": { getRootUrl: () => "https://letterpad.app" },
    "@/lib/publications": { getPublicationSiteUrl: async () => "" },
    "./helpers": { getSocialLink: (value) => value },
    "./utils/dbTypeCheck": { convertNotificationMetaIn: (value) => value },
    "../mail/enqueueEmailAndSend": { enqueueEmailAndSend: async () => {} },
    "../services/author": {
      getAuthor: async () => null,
      getPermissionFromAuthor: async () => [],
      getRoleFromAuthor: async () => null,
      updateAuthor: async () => null,
    },
    "../types": { EmailTemplates: {} },
    ...overrides,
  }).exports.default;
}

const publication = {
  id: "pub-1",
  owner_id: "owner-1",
  name: "Publication",
  slug: "publication",
};

test("comment update and delete are scoped to the signed-in author and post publication", async () => {
  const whereArgs = [];
  const resolver = commentResolver();
  const context = {
    session: { user: { id: "attacker-1" } },
    publication,
    prisma: {
      comment: {
        updateMany: async (args) => (whereArgs.push(args.where), { count: 0 }),
        deleteMany: async (args) => (whereArgs.push(args.where), { count: 0 }),
      },
    },
  };

  const update = await resolver.Mutation.updateComment(
    null,
    { comment_id: "victim-comment", content: "changed" },
    context
  );
  const deleted = await resolver.Mutation.deleteComment(
    null,
    { comment_id: "victim-comment" },
    context
  );

  assert.match(update.message, /unavailable/i);
  assert.equal(deleted, false);
  assert.equal(whereArgs[0].author_id, "attacker-1");
  assert.equal(whereArgs[0].post.publication_id, "pub-1");
  assert.equal(whereArgs[1].author_id, "attacker-1");
  assert.equal(whereArgs[1].post.publication_id, "pub-1");
  assert.deepEqual(whereArgs[1].replies, { none: {} });
});

test("reply creation rejects a parent comment from a different post before writing", async () => {
  let created = 0;
  const resolver = commentResolver();
  const result = await resolver.Mutation.createComment(
    null,
    { post_id: "post-1", parent_id: "comment-on-post-2", content: "reply" },
    {
      clientSession: { user: { id: "reader-1" } },
      publication,
      prisma: {
        post: { findFirst: async () => ({ id: "post-1" }) },
        comment: {
          findFirst: async ({ where }) => {
            assert.deepEqual(where, {
              id: "comment-on-post-2",
              post_id: "post-1",
            });
            return null;
          },
          create: async () => (created++, { id: "never" }),
        },
      },
    }
  );
  assert.match(result.message, /this post/i);
  assert.equal(created, 0);
});

test("public draft comments and likes are rejected within the active publication", async () => {
  const commentResolverSet = commentResolver();
  let commentReads = 0;
  const commentWhere = [];
  const comments = await commentResolverSet.Query.comments(
    null,
    { post_id: "draft-1" },
    {
      publication,
      prisma: {
        post: {
          findFirst: async ({ where }) => (commentWhere.push(where), null),
        },
        comment: { findMany: async () => (commentReads++, []) },
      },
    }
  );
  assert.deepEqual(comments, []);
  assert.equal(commentReads, 0);
  assert.deepEqual(commentWhere[0].AND[1], {
    status: "published",
    banned: false,
    publication_id: "pub-1",
  });

  const postResolverSet = postResolver();
  let likesCreated = 0;
  const likeWhere = [];
  const liked = await postResolverSet.Mutation.likePost(
    null,
    { postId: "draft-1" },
    {
      session: { user: { id: "reader-1" } },
      publication,
      prisma: {
        post: {
          findFirst: async ({ where }) => (likeWhere.push(where), null),
        },
        likes: { create: async () => likesCreated++ },
      },
    }
  );
  assert.equal(liked.ok, false);
  assert.match(liked.message, /unavailable/i);
  assert.equal(likesCreated, 0);
  assert.deepEqual(likeWhere[0].AND[1], commentWhere[0].AND[1]);
});

test("selected publication interaction visibility scopes writers to their posts and owners to their publication", () => {
  const { interactionPostWhere } = loadTs(
    "src/lib/publication-interactions.ts"
  ).exports;
  const scope = { publication_id: "pub-1" };
  const writerWhere = interactionPostWhere({
    publication,
    publicationAccess: { ...publication, role: "writer" },
    session: { user: { id: "writer-1" } },
  });
  assert.deepEqual(writerWhere, {
    AND: [
      scope,
      {
        OR: [
          { status: "published", banned: false },
          { ...scope, author_id: "writer-1", type: "post" },
        ],
      },
    ],
  });

  const ownerWhere = interactionPostWhere({
    publication,
    publicationAccess: { ...publication, role: "owner" },
    session: { user: { id: "owner-1" } },
  });
  assert.deepEqual(ownerWhere, {
    AND: [
      scope,
      {
        OR: [{ status: "published", banned: false }, scope],
      },
    ],
  });
});

test("account deletion is blocked while the account owns a publication or has retained posts", async () => {
  const resolver = authorResolver();
  for (const counts of [
    { owned: 1, retained: 0 },
    { owned: 0, retained: 1 },
  ]) {
    let deletes = 0;
    const result = await resolver.Mutation.deleteAuthor(
      null,
      {},
      {
        session: { user: { id: "author-1" } },
        prisma: {
          publication: { count: async () => counts.owned },
          post: { count: async () => counts.retained },
          author: { delete: async () => deletes++ },
        },
      }
    );
    assert.equal(result.ok, false);
    assert.match(result.message, /publication|retained posts/i);
    assert.equal(deletes, 0);
  }
});
