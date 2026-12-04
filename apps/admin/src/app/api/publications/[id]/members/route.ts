import { sendMail } from "@/graphql/mail/sendMail";
import { hasCredentials } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import {
  inviteEmail,
  issuePublicationInvite,
  listPublicationTeam,
  PublicationError,
} from "@/lib/publication-team";
import { getRootUrl } from "@/shared/getRootUrl";
import logger from "@/shared/logger";

import {
  publicationFailure,
  publicationInput,
  reply,
  requirePublicationOwner,
} from "../../shared";

type Route = { params: { id: string } };

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: Route) {
  try {
    const publication = await requirePublicationOwner(params.id);
    return reply(await listPublicationTeam(prisma, publication.id));
  } catch (error) {
    return publicationFailure(error);
  }
}

export async function POST(request: Request, { params }: Route) {
  try {
    const publication = await requirePublicationOwner(params.id);
    const { email: value } = await publicationInput(request);
    const email = inviteEmail(value);
    const url = new URL("join-publication", getRootUrl());
    url.searchParams.set(
      "token",
      await issuePublicationInvite(prisma, publication.id, email)
    );
    let emailSent = false;
    if (hasCredentials()) {
      try {
        const deliveries = await sendMail(
          {
            to: email,
            subject: "You’ve been invited to write on Letterpad",
            html: `<p>You’ve been invited to join a Letterpad publication as a writer.</p><p><a href="${url.href}">Accept invitation</a>. This link expires in seven days.</p>`,
          },
          undefined,
          false
        );
        emailSent = Boolean(
          deliveries?.some(
            (delivery) => !delivery.skipped && delivery.accepted.length
          )
        );
      } catch {
        logger.error("Publication invitation email could not be sent");
      }
    }
    return reply({ inviteUrl: url.href, emailSent }, 201);
  } catch (error) {
    return publicationFailure(error);
  }
}

export async function DELETE(request: Request, { params }: Route) {
  try {
    const publication = await requirePublicationOwner(params.id);
    const { authorId, inviteId } = await publicationInput(request);
    if (typeof authorId === "string" && inviteId === undefined) {
      const result = await prisma.publicationMember.deleteMany({
        where: {
          publication_id: publication.id,
          author_id: authorId,
          role: "writer",
        },
      });
      if (!result.count)
        throw new PublicationError("Writer membership not found.", 404);
    } else if (typeof inviteId === "string" && authorId === undefined) {
      const result = await prisma.publicationInvite.updateMany({
        where: {
          id: inviteId,
          publication_id: publication.id,
          revokedAt: null,
          acceptedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      if (!result.count)
        throw new PublicationError("Pending invitation not found.", 404);
    } else {
      throw new PublicationError(
        "Choose a writer or invitation to remove.",
        400
      );
    }
    return reply({ ok: true });
  } catch (error) {
    return publicationFailure(error);
  }
}
