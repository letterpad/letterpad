import { prisma } from "@/lib/prisma";
import { createPublication } from "@/lib/publication-team";
import {
  listPublicationAccess,
  PUBLICATION_HEADER,
  publicationCookieValue,
} from "@/lib/publications";

import {
  publicationFailure,
  publicationInput,
  publicationSessionId,
  reply,
} from "./shared";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const authorId = await publicationSessionId();
    const publications = await listPublicationAccess(prisma, authorId);
    const header = request.headers.get(PUBLICATION_HEADER);
    const requested =
      header ?? publicationCookieValue(request.headers.get("cookie"));
    const match = publications.find(({ id }) => id === requested);
    return reply({
      publications: publications.map(({ id, name, slug, role }) => ({
        id,
        name,
        slug,
        role,
      })),
      activePublicationId:
        match?.id ?? (header === null ? (publications[0]?.id ?? null) : null),
    });
  } catch (error) {
    return publicationFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const authorId = await publicationSessionId();
    const input = await publicationInput(request);
    const publication = await createPublication(prisma, authorId, input);
    return reply({ publication, publicationId: publication.id }, 201);
  } catch (error) {
    return publicationFailure(error);
  }
}
