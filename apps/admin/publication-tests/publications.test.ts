import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, expect, test } from "bun:test";

import { deleteMedia } from "../src/graphql/services/media/deleteMedia";
import { createPost } from "../src/graphql/services/post/createPost";
import { updatePost } from "../src/graphql/services/post/updatePost";
import { updateSetting } from "../src/graphql/services/setting/updateSetting";
import {
  acceptPublicationInvite,
  createPublication,
  issuePublicationInvite,
  listPublicationTeam,
} from "../src/lib/publication-team";
import {
  editablePostWhere,
  findPublicPublication,
  getPublicationAccess,
  publicationResourceWhere,
  resolvePublicationAccess,
} from "../src/lib/publications";

const admin = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const directory = mkdtempSync(join(tmpdir(), "letterpad-publication-test-"));
const databaseUrl = "file:" + join(directory, "test.db");
const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
const originalRoot = process.env.NEXT_PUBLIC_ROOT_URL;

let publicationId: string;
let anotherPublicationId: string;

beforeAll(async () => {
  process.env.NEXT_PUBLIC_ROOT_URL = "https://letterpad.app";
  execFileSync(
    "node",
    [
      require.resolve("prisma"),
      "migrate",
      "deploy",
      "--schema",
      join(admin, "prisma/sqlite/schema.prisma"),
    ],
    {
      env: {
        ...process.env,
        CHECKPOINT_DISABLE: "1",
        DATABASE_URL: databaseUrl,
      },
    }
  );
  for (const [id, verified] of [
    ["owner", true],
    ["writer", true],
    ["reader", true],
    ["unverified", false],
    ["outsider", true],
  ] as const) {
    await prisma.author.create({
      data: { id, email: `${id}@example.com`, verified },
    });
  }
  publicationId = (
    await createPublication(prisma, "owner", {
      name: "Main publication",
      slug: "main-publication",
    })
  ).id;
  anotherPublicationId = (
    await createPublication(prisma, "outsider", {
      name: "Other publication",
      slug: "other-publication",
    })
  ).id;
}, 30_000);

afterAll(async () => {
  await prisma.$disconnect();
  rmSync(directory, { recursive: true, force: true });
  if (originalRoot === undefined) delete process.env.NEXT_PUBLIC_ROOT_URL;
  else process.env.NEXT_PUBLIC_ROOT_URL = originalRoot;
});

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

test("creates a publication only when requested and keeps ownership unique", async () => {
  expect(await getPublicationAccess(prisma, "reader")).toBeNull();
  expect(
    await prisma.setting.findUnique({ where: { author_id: "reader" } })
  ).toBeNull();
  expect(await getPublicationAccess(prisma, "owner")).toMatchObject({
    id: publicationId,
    role: "owner",
  });
  expect(
    await getPublicationAccess(prisma, "owner", anotherPublicationId)
  ).toBeNull();
  expect(
    await resolvePublicationAccess(prisma, "owner", null, anotherPublicationId)
  ).toMatchObject({ id: publicationId });
  expect(
    await resolvePublicationAccess(prisma, "owner", anotherPublicationId)
  ).toBeNull();

  await expect(
    createPublication(prisma, "owner", {
      name: "Duplicate owner",
      slug: "another-publication",
    })
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    createPublication(prisma, "reader", {
      name: "Duplicate slug",
      slug: "main-publication",
    })
  ).rejects.toMatchObject({ status: 409 });
});

test("publication writes reject unresolved scope even when the actor owns a publication", async () => {
  const post = await prisma.post.create({
    data: {
      author_id: "owner",
      publication_id: publicationId,
      title: "Original draft",
      slug: "original-draft",
      html: "",
      page_data: "{}",
    },
  });
  const session = { user: { id: "owner" } };
  const denied = await resolvePublicationAccess(
    prisma,
    "owner",
    anotherPublicationId,
    publicationId
  );
  expect(denied).toBeNull();

  // Cover a rejected selection as well as a malformed call missing context.
  const scopes = [
    { prisma, session, publicationAccess: denied },
    { prisma, session } as Parameters<typeof createPost>[1],
  ];
  for (const context of scopes) {
    expect(
      await createPost({ data: { title: "Disallowed creation" } }, context)
    ).toMatchObject({ __typename: "PostError" });
    expect(
      await updatePost(
        { data: { id: post.id, title: "Disallowed edit" } },
        context
      )
    ).toMatchObject({ __typename: "PostError" });
    expect(
      await updateSetting(
        { options: [{ site_title: "Disallowed settings edit" }] },
        context
      )
    ).toMatchObject({ __typename: "UnAuthorized" });
  }
  expect(
    await prisma.post.findUnique({ where: { id: post.id } })
  ).toMatchObject({ title: "Original draft" });
  expect(
    await prisma.post.count({ where: { title: "Disallowed creation" } })
  ).toBe(0);
  expect(
    await prisma.setting.findUnique({
      where: { publication_id: publicationId },
    })
  ).toMatchObject({ site_title: "Main publication" });
  await prisma.post.delete({ where: { id: post.id } });
});

test("resolves legacy owner tokens, publication tokens, platform subdomains and mapped domains", async () => {
  await prisma.domain.create({
    data: {
      author_id: "owner",
      publication_id: publicationId,
      name: "custom.example",
      mapped: true,
      ssl: true,
    },
  });
  const expected = { id: publicationId, owner_id: "owner" };
  expect(
    await findPublicPublication(prisma, "Bearer owner", null)
  ).toMatchObject(expected);
  expect(
    await findPublicPublication(prisma, `Bearer ${publicationId}`, null)
  ).toMatchObject(expected);
  expect(
    await findPublicPublication(prisma, null, "main-publication.letterpad.app")
  ).toMatchObject(expected);
  expect(
    await findPublicPublication(prisma, null, "Custom.Example")
  ).toMatchObject(expected);
  expect(
    await findPublicPublication(
      prisma,
      null,
      "main-publication.letterpad.app.example"
    )
  ).toBeNull();
  expect(await findPublicPublication(prisma, "Bearer reader", null)).toBeNull();
});

test("stores invitations as hashes and atomically accepts only once for a verified matching account", async () => {
  const token = await issuePublicationInvite(
    prisma,
    publicationId,
    "writer@example.com"
  );
  const row = await prisma.publicationInvite.findUniqueOrThrow({
    where: { token_hash: hash(token) },
  });
  expect(row.token_hash).not.toBe(token);
  expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeGreaterThan(
    6.99 * 24 * 60 * 60 * 1000
  );

  await expect(
    acceptPublicationInvite(prisma, "reader", token)
  ).rejects.toMatchObject({ status: 403 });
  const results = await Promise.allSettled([
    acceptPublicationInvite(prisma, "writer", token),
    acceptPublicationInvite(prisma, "writer", token),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled")
  ).toHaveLength(1);
  const failure = results.find((result) => result.status === "rejected");
  expect(failure).toMatchObject({ reason: { status: 410 } });

  expect(await getPublicationAccess(prisma, "writer")).toMatchObject({
    id: publicationId,
    role: "writer",
  });
  expect(
    await getPublicationAccess(prisma, "writer", anotherPublicationId)
  ).toBeNull();
  expect((await listPublicationTeam(prisma, publicationId)).invites).toEqual(
    []
  );

  const unverified = await issuePublicationInvite(
    prisma,
    publicationId,
    "unverified@example.com"
  );
  await expect(
    acceptPublicationInvite(prisma, "unverified", unverified)
  ).rejects.toMatchObject({ status: 403 });
}, 20_000);

test("resending revokes the old token and expiration blocks acceptance", async () => {
  const original = await issuePublicationInvite(
    prisma,
    publicationId,
    "reader@example.com"
  );
  const current = await issuePublicationInvite(
    prisma,
    publicationId,
    "reader@example.com"
  );
  expect(
    await prisma.publicationInvite.findUniqueOrThrow({
      where: { token_hash: hash(original) },
    })
  ).toMatchObject({ revokedAt: expect.any(Date) });
  await expect(
    acceptPublicationInvite(prisma, "reader", original)
  ).rejects.toMatchObject({ status: 410 });

  await prisma.publicationInvite.update({
    where: { token_hash: hash(current) },
    data: { expiresAt: new Date(0) },
  });
  await expect(
    acceptPublicationInvite(prisma, "reader", current)
  ).rejects.toMatchObject({ status: 410 });
  expect(await getPublicationAccess(prisma, "reader")).toBeNull();
});

test("isolates posts and site pages across publications and byline roles", async () => {
  await prisma.publicationMember.upsert({
    where: {
      publication_id_author_id: {
        publication_id: publicationId,
        author_id: "writer",
      },
    },
    create: {
      publication_id: publicationId,
      author_id: "writer",
      role: "writer",
    },
    update: {},
  });
  for (const fixture of [
    {
      id: "owner-draft",
      author_id: "owner",
      publication_id: publicationId,
      type: "post",
      status: "draft",
    },
    {
      id: "writer-draft",
      author_id: "writer",
      publication_id: publicationId,
      type: "post",
      status: "draft",
    },
    {
      id: "site-page",
      author_id: "owner",
      publication_id: publicationId,
      type: "page",
      status: "published",
    },
    {
      id: "other-publication",
      author_id: "writer",
      publication_id: anotherPublicationId,
      type: "post",
      status: "published",
    },
  ]) {
    await prisma.post.create({
      data: { ...fixture, html: "", page_data: "{}" },
    });
  }

  const owner = (await getPublicationAccess(prisma, "owner", publicationId))!;
  const writer = (await getPublicationAccess(prisma, "writer", publicationId))!;
  const readIds = async (
    where: Parameters<typeof prisma.post.findMany>[0]["where"]
  ) =>
    (
      await prisma.post.findMany({
        where,
        select: { id: true },
        orderBy: { id: "asc" },
      })
    ).map(({ id }) => id);

  expect(await readIds(editablePostWhere(owner, "owner"))).toEqual([
    "owner-draft",
    "site-page",
    "writer-draft",
  ]);
  expect(await readIds(editablePostWhere(writer, "writer"))).toEqual([
    "writer-draft",
  ]);
  expect(
    await readIds({ ...publicationResourceWhere(owner), status: "published" })
  ).toEqual(["site-page"]);

  await prisma.publicationMember.delete({
    where: {
      publication_id_author_id: {
        publication_id: publicationId,
        author_id: "writer",
      },
    },
  });
  expect(
    await getPublicationAccess(prisma, "writer", publicationId)
  ).toBeNull();
  expect(
    (await prisma.post.findUniqueOrThrow({ where: { id: "writer-draft" } }))
      .author_id
  ).toBe("writer");
});

test("prevents a writer from deleting uploads used by retained posts in the same publication", async () => {
  await prisma.publicationMember.create({
    data: {
      publication_id: publicationId,
      author_id: "writer",
      role: "writer",
    },
  });
  const owner = (await getPublicationAccess(prisma, "owner", publicationId))!;
  const writer = (await getPublicationAccess(prisma, "writer", publicationId))!;
  const actor = (id: string, publicationAccess: typeof writer) =>
    ({ prisma, session: { user: { id } }, publicationAccess }) as Parameters<
      typeof deleteMedia
    >[1];
  const upload = (url: string, authorId = "writer") =>
    prisma.upload.create({
      data: {
        url,
        name: url,
        width: 100,
        height: 100,
        author_id: authorId,
        publication_id: publicationId,
      },
    });

  for (const field of ["cover_image", "html", "html_draft", "page_data"]) {
    const referenced = await upload(`/uploads/${field}.jpg`);
    const url = "https://letterpad.app" + referenced.url;
    await prisma.post.create({
      data: {
        author_id: "owner",
        publication_id: publicationId,
        type: "page",
        status: "trashed",
        html: "",
        page_data: "{}",
        [field]: url,
      },
    });
    expect(
      await deleteMedia({ ids: [referenced.id] }, actor("writer", writer))
    ).toMatchObject({
      __typename: "UnAuthorized",
    });
    expect(
      await prisma.upload.findUnique({ where: { id: referenced.id } })
    ).not.toBeNull();
    expect(
      await deleteMedia({ ids: [referenced.id] }, actor("owner", owner))
    ).toMatchObject({ ok: true });
    expect(
      await prisma.upload.findUnique({ where: { id: referenced.id } })
    ).toBeNull();
  }

  const otherPublication = await upload("/uploads/other-publication.jpg");
  await prisma.post.create({
    data: {
      author_id: "outsider",
      publication_id: anotherPublicationId,
      html: otherPublication.url,
      page_data: "{}",
    },
  });
  const otherOwner = await upload("/uploads/owner.jpg", "owner");
  expect(
    await deleteMedia(
      { ids: [otherPublication.id, otherOwner.id] },
      actor("writer", writer)
    )
  ).toMatchObject({ ok: true });
  expect(
    await prisma.upload.findUnique({ where: { id: otherPublication.id } })
  ).toBeNull();
  expect(
    await prisma.upload.findUnique({ where: { id: otherOwner.id } })
  ).not.toBeNull();
});

test("backfills existing sites and safely replays their resource links", () => {
  const legacyDatabase = join(directory, "legacy.db");
  const database = new Database(legacyDatabase);
  const migrationRoot = join(admin, "prisma/sqlite/migrations");
  const migrations = readdirSync(migrationRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(migrationRoot, entry.name, "migration.sql"))
    .sort();
  const apply = (path: string) => database.exec(readFileSync(path, "utf8"));

  try {
    migrations.slice(0, -1).forEach(apply);
    database.exec(`
      INSERT INTO "Author" (id, name, username, email, password, bio, occupation, company_name, avatar, role_id)
        VALUES ('legacy-owner', 'Original Author', 'old-blog', 'old@example.com', '', '', '', '', '', 1);
      INSERT INTO "Setting" (id, author_id, site_title, site_tagline, site_email, site_url, site_footer,
        site_description, cloudinary_key, cloudinary_name, cloudinary_secret, css, theme, client_token,
        intro_dismissed, menu)
        VALUES ('old-setting', 'legacy-owner', 'Established Site', '', '', 'https://custom.example', '',
          '', '', '', '', '', 'minimal', '', 1, '[{"label":"Home"}]');
      INSERT INTO "Domain" (author_id, name, mapped, ssl) VALUES ('legacy-owner', 'custom.example', 1, 1);
      INSERT INTO "Post" (id, author_id, slug, html, status) VALUES ('old-post', 'legacy-owner', 'old-story', 'Article', 'published');
      INSERT INTO "Subscriber" (author_id, email, verified) VALUES ('legacy-owner', 'reader@example.com', 1);
      INSERT INTO "Upload" (author_id, name, url, width, height)
        VALUES ('legacy-owner', 'old.jpg', '/uploads/old.jpg', 100, 100);
    `);

    apply(migrations[migrations.length - 1]);
    expect(
      database.query('SELECT id, name, slug, owner_id FROM "Publication"').all()
    ).toEqual([
      {
        id: "legacy-owner",
        name: "Established Site",
        slug: "old-blog",
        owner_id: "legacy-owner",
      },
    ]);
    expect(
      database
        .query(
          'SELECT publication_id, author_id, role FROM "PublicationMember"'
        )
        .all()
    ).toEqual([
      {
        publication_id: "legacy-owner",
        author_id: "legacy-owner",
        role: "owner",
      },
    ]);
    const resources = [
      { table: "Setting", field: "site_url", value: "https://custom.example" },
      { table: "Domain", field: "name", value: "custom.example" },
      { table: "Post", field: "slug", value: "old-story" },
      { table: "Subscriber", field: "email", value: "reader@example.com" },
      { table: "Upload", field: "url", value: "/uploads/old.jpg" },
    ];
    for (const { table, field, value } of resources) {
      expect(
        database
          .query(`SELECT publication_id, ${field} AS value FROM "${table}"`)
          .get()
      ).toEqual({ publication_id: "legacy-owner", value });
    }
    expect(database.query('SELECT menu FROM "Setting"').get()).toEqual({
      menu: '[{"label":"Home"}]',
    });

    database.exec(`
      INSERT INTO "Author" (id, email) VALUES ('new-reader', 'new@example.com');
      UPDATE "Upload" SET publication_id = NULL;
    `);
    for (let replay = 0; replay < 2; replay++) {
      execFileSync(
        process.execPath,
        ["run", join(admin, "scripts/backfillPublications.ts")],
        {
          cwd: admin,
          env: { ...process.env, DATABASE_URL: "file:" + legacyDatabase },
        }
      );
    }
    expect(database.query('SELECT publication_id FROM "Upload"').get()).toEqual(
      { publication_id: "legacy-owner" }
    );
    expect(
      database.query('SELECT COUNT(*) AS count FROM "Publication"').get()
    ).toEqual({ count: 1 });
  } finally {
    database.close();
  }
}, 30_000);
