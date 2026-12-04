import { createHash, randomBytes } from "node:crypto";

import { Prisma, PrismaClient } from "@prisma/client";

import { defaultSettings } from "@/graphql/db/seed/constants";
import { normalizeEmail } from "@/lib/email-address";
import { defaultPublicationSiteUrl } from "@/lib/publications";
import { sanitizeUsername } from "@/shared/utils";

const INVITE_LIFETIME = 7 * 24 * 60 * 60 * 1000;

export class PublicationError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function databaseErrorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : null;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function inviteEmail(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value.trim())
  ) {
    throw new PublicationError("Enter a valid email address.", 400);
  }
  try {
    return normalizeEmail(value);
  } catch {
    throw new PublicationError("Enter a valid email address.", 400);
  }
}

export async function createPublication(
  prisma: PrismaClient,
  authorId: string,
  input: { name?: unknown; slug?: unknown }
) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const slug =
    typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  if (!name || name.length > 100) {
    throw new PublicationError(
      "Enter a publication name of 1–100 characters.",
      400
    );
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !sanitizeUsername(slug)) {
    throw new PublicationError(
      "Enter a publication slug of 4–30 letters, numbers, or hyphens.",
      400
    );
  }
  const author = await prisma.author.findUnique({
    where: { id: authorId },
    select: { id: true },
  });
  if (!author)
    throw new PublicationError("Sign in to create a publication.", 401);

  try {
    return await prisma.$transaction(async (transaction) => {
      const publication = await transaction.publication.create({
        data: { name, slug, owner_id: authorId },
      });
      let siteUrl = defaultPublicationSiteUrl(slug);
      if (process.env.LETTERPAD_PREVIEW === "true" && process.env.PREVIEW_CLIENT_URL) {
        const previewUrl = new URL(process.env.PREVIEW_CLIENT_URL);
        previewUrl.searchParams.set("publication", publication.id);
        siteUrl = previewUrl.href;
      }
      await transaction.publicationMember.create({
        data: {
          publication_id: publication.id,
          author_id: authorId,
          role: "owner",
        },
      });
      await transaction.setting.upsert({
        where: { author_id: authorId },
        create: {
          ...defaultSettings,
          author_id: authorId,
          publication_id: publication.id,
          site_title: name,
          site_url: siteUrl,
        },
        update: {
          publication_id: publication.id,
          site_title: name,
          site_url: siteUrl,
        },
      });
      return { id: publication.id, name, slug, role: "owner" as const };
    });
  } catch (error) {
    if (databaseErrorCode(error) === "P2002") {
      const alreadyOwns = await prisma.publication.findUnique({
        where: { owner_id: authorId },
        select: { id: true },
      });
      throw new PublicationError(
        alreadyOwns
          ? "You already own a publication."
          : "That publication slug is taken.",
        409
      );
    }
    throw error;
  }
}

export async function listPublicationTeam(
  prisma: PrismaClient,
  publicationId: string
) {
  const [members, invites] = await Promise.all([
    prisma.publicationMember.findMany({
      where: { publication_id: publicationId },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        role: true,
        author_id: true,
        author: { select: { name: true, email: true, username: true } },
      },
    }),
    prisma.publicationInvite.findMany({
      where: {
        publication_id: publicationId,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, expiresAt: true },
    }),
  ]);

  return {
    members: members.map(({ author, ...membership }) => ({
      ...membership,
      ...author,
    })),
    invites,
  };
}

export async function issuePublicationInvite(
  prisma: PrismaClient,
  publicationId: string,
  email: string
) {
  const token = randomBytes(32).toString("base64url");
  await withSerializableTransaction(prisma, async (transaction) => {
    const members = await transaction.publicationMember.findMany({
      where: { publication_id: publicationId },
      select: { author: { select: { email: true } } },
    });
    if (members.some(({ author }) => inviteEmail(author.email) === email)) {
      throw new PublicationError(
        "That email already belongs to a publication member.",
        409
      );
    }
    const now = new Date();
    await transaction.publicationInvite.updateMany({
      where: {
        publication_id: publicationId,
        email,
        revokedAt: null,
        acceptedAt: null,
      },
      data: { revokedAt: now },
    });
    await transaction.publicationInvite.create({
      data: {
        publication_id: publicationId,
        email,
        token_hash: hashToken(token),
        expiresAt: new Date(now.getTime() + INVITE_LIFETIME),
      },
    });
  });
  return token;
}

export async function acceptPublicationInvite(
  prisma: PrismaClient,
  authorId: string,
  token: unknown
) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new PublicationError("This invitation is invalid.", 400);
  }

  return withSerializableTransaction(prisma, async (transaction) => {
    const invite = await transaction.publicationInvite.findUnique({
      where: { token_hash: hashToken(token) },
      include: { publication: { select: { owner_id: true } } },
    });
    const now = new Date();
    if (
      !invite?.publication ||
      invite.expiresAt <= now ||
      invite.acceptedAt ||
      invite.revokedAt
    ) {
      throw new PublicationError(
        "This invitation has expired or is no longer available.",
        410
      );
    }

    const author = await transaction.author.findUnique({
      where: { id: authorId },
      select: { email: true, verified: true, emailVerified: true },
    });
    if (
      !author ||
      (!author.verified && !author.emailVerified) ||
      inviteEmail(author.email) !== invite.email
    ) {
      throw new PublicationError(
        "Sign in with the verified email address on the invitation.",
        403
      );
    }
    const consumed = await transaction.publicationInvite.updateMany({
      where: {
        id: invite.id,
        expiresAt: { gt: now },
        revokedAt: null,
        acceptedAt: null,
      },
      data: { acceptedAt: now },
    });
    if (consumed.count !== 1) {
      throw new PublicationError(
        "This invitation is no longer available.",
        410
      );
    }
    await transaction.publicationMember.upsert({
      where: {
        publication_id_author_id: {
          publication_id: invite.publication_id,
          author_id: authorId,
        },
      },
      create: {
        publication_id: invite.publication_id,
        author_id: authorId,
        role: invite.publication.owner_id === authorId ? "owner" : "writer",
      },
      update: {},
    });
    return invite.publication_id;
  });
}

async function withSerializableTransaction<T>(
  prisma: PrismaClient,
  action: (transaction: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(action, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (attempt === 3 || databaseErrorCode(error) !== "P2034") throw error;
    }
  }
}
