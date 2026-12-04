import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect, test } from "bun:test";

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
