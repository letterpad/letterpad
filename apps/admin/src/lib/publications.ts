import { Prisma, PrismaClient, Publication } from "@prisma/client";

import { getRootUrl } from "@/shared/getRootUrl";

export const PUBLICATION_HEADER = "x-publication-id";
export const PUBLICATION_COOKIE = "letterpad_publication";

type PublicationRole = "owner" | "writer";
export type PublicationIdentity = Pick<
  Publication,
  "id" | "name" | "slug" | "owner_id"
>;
export type PublicationAccess = PublicationIdentity & { role: PublicationRole };
type PublicationScope = Pick<PublicationIdentity, "id" | "owner_id">;

const selectPublication = { id: true, name: true, slug: true, owner_id: true };

export async function listPublicationAccess(
  prisma: PrismaClient,
  authorId: string
) {
  const members = await prisma.publicationMember.findMany({
    where: { author_id: authorId },
    orderBy: [{ createdAt: "asc" }, { publication_id: "asc" }],
    select: { role: true, publication: { select: selectPublication } },
  });
  const publications: PublicationAccess[] = [];
  for (const { role, publication } of members) {
    if (role === "owner" && publication.owner_id === authorId) {
      publications.unshift({ ...publication, role });
    } else if (role === "writer" && publication.owner_id !== authorId) {
      publications.push({ ...publication, role });
    }
  }
  return publications;
}

export async function getPublicationAccess(
  prisma: PrismaClient,
  authorId: string,
  requestedId?: string | null
) {
  if (!requestedId)
    return (await listPublicationAccess(prisma, authorId))[0] ?? null;
  const member = await prisma.publicationMember.findUnique({
    where: {
      publication_id_author_id: {
        publication_id: requestedId,
        author_id: authorId,
      },
    },
    select: { role: true, publication: { select: selectPublication } },
  });
  if (!member) return null;
  const { publication, role } = member;
  if (role === "owner" && publication.owner_id === authorId) {
    return { ...publication, role } satisfies PublicationAccess;
  }
  if (role === "writer" && publication.owner_id !== authorId) {
    return { ...publication, role } satisfies PublicationAccess;
  }
  return null;
}

export function publicationCookieValue(cookieHeader: string | null) {
  return cookieHeader
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(PUBLICATION_COOKIE + "="))
    ?.slice(PUBLICATION_COOKIE.length + 1);
}

export async function resolvePublicationAccess(
  prisma: PrismaClient,
  authorId: string,
  header: string | null,
  cookie?: string
) {
  if (header !== null)
    return header ? getPublicationAccess(prisma, authorId, header) : null;
  return (
    (cookie && (await getPublicationAccess(prisma, authorId, cookie))) ||
    getPublicationAccess(prisma, authorId)
  );
}

export function publicationResourceWhere(publication: PublicationScope) {
  // IDs match owner IDs only for migrated publications. Old records can still
  // be read by their original owner during the additive migration.
  return publication.id === publication.owner_id
    ? {
        OR: [
          { publication_id: publication.id },
          { publication_id: null, author_id: publication.owner_id },
        ],
      }
    : { publication_id: publication.id };
}

export function editablePostWhere(
  publication: PublicationAccess,
  authorId: string
): Prisma.PostWhereInput {
  return {
    ...publicationResourceWhere(publication),
    ...(publication.role === "writer"
      ? { author_id: authorId, type: "post" }
      : {}),
  };
}

export function editableMediaWhere(
  publication: PublicationAccess,
  authorId: string
): Prisma.UploadWhereInput {
  return {
    ...publicationResourceWhere(publication),
    ...(publication.role === "writer" ? { author_id: authorId } : {}),
  };
}

export function defaultPublicationSiteUrl(slug: string) {
  return `https://${slug}.${new URL(getRootUrl()).hostname}`;
}

export async function getPublicationSiteUrl(
  prisma: PrismaClient,
  publication: PublicationIdentity
) {
  const setting = await prisma.setting.findFirst({
    where: publicationResourceWhere(publication),
    select: { site_url: true },
  });
  const configured = setting?.site_url?.trim();
  if (configured) {
    try {
      return new URL(configured).href.replace(/\/$/, "");
    } catch {
      // Preserve the host of records stored before site URLs required a scheme.
      try {
        return new URL(`https://${configured}`).href.replace(/\/$/, "");
      } catch {
        // Fall through to the publication subdomain.
      }
    }
  }
  return defaultPublicationSiteUrl(publication.slug);
}

export async function findPublicPublication(
  prisma: PrismaClient,
  authHeader: string | null,
  identifier: string | null
): Promise<PublicationIdentity | null> {
  const token = authHeader?.trim().split(/\s+/).pop();
  if (token && token !== "null") {
    const publication = await prisma.publication.findFirst({
      where: { OR: [{ id: token }, { owner_id: token }] },
      select: selectPublication,
    });
    if (publication) return publication;
  }
  if (!identifier) return null;
  const hostname = identifier.trim().toLowerCase().replace(/\.$/, "");
  const configuredDomain = new URL(getRootUrl()).hostname;
  const suffix = [configuredDomain, "letterpad.app"].find((domain) =>
    hostname.endsWith(`.${domain}`)
  );
  if (suffix) {
    const slug = hostname.slice(0, -suffix.length - 1);
    if (!slug.includes(".")) {
      const publication = await prisma.publication.findUnique({
        where: { slug },
        select: selectPublication,
      });
      if (publication) return publication;
    }
  }
  if (
    hostname.startsWith("letterpad-client-git") &&
    hostname.endsWith(".vercel.app")
  ) {
    return prisma.publication.findUnique({
      where: { slug: "demo" },
      select: selectPublication,
    });
  }
  const domain = await prisma.domain.findFirst({
    where: { name: hostname, mapped: true },
    select: {
      publication: { select: selectPublication },
      author: { select: { owned_publication: { select: selectPublication } } },
    },
  });
  return domain?.publication ?? domain?.author?.owned_publication ?? null;
}
