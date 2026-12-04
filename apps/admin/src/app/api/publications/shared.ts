import { getServerSession } from "@/graphql/context";
import { prisma } from "@/lib/prisma";
import { PublicationError } from "@/lib/publication-team";
import { getPublicationAccess } from "@/lib/publications";
import logger from "@/shared/logger";

export const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function publicationFailure(error: unknown) {
  if (error instanceof PublicationError)
    return reply({ error: error.message }, error.status);
  logger.error("Publication request failed", error);
  return reply({ error: "Could not complete the publication request." }, 500);
}

export async function publicationSessionId() {
  const authorId = (await getServerSession())?.user?.id;
  if (!authorId) throw new PublicationError("Sign in to continue.", 401);
  return authorId;
}

export async function requirePublicationOwner(publicationId: string) {
  const authorId = await publicationSessionId();
  const access = await getPublicationAccess(prisma, authorId, publicationId);
  if (!publicationId || access?.role !== "owner") {
    throw new PublicationError(
      "Only the publication owner can manage the team.",
      403
    );
  }
  return access;
}

export async function publicationInput(request: Request) {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? ""
    )
  ) {
    throw new PublicationError("Send a JSON request.", 415);
  }
  try {
    const input: unknown = await request.json();
    if (typeof input !== "object" || input === null || Array.isArray(input))
      throw new Error();
    return input as Record<string, unknown>;
  } catch {
    throw new PublicationError("Send a valid JSON object.", 400);
  }
}
