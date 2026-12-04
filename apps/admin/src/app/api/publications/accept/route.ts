import { prisma } from "@/lib/prisma";
import { acceptPublicationInvite } from "@/lib/publication-team";

import {
  publicationFailure,
  publicationInput,
  publicationSessionId,
  reply,
} from "../shared";

export async function POST(request: Request) {
  try {
    const authorId = await publicationSessionId();
    const { token } = await publicationInput(request);
    const publicationId = await acceptPublicationInvite(
      prisma,
      authorId,
      token
    );
    return reply({ publicationId });
  } catch (error) {
    return publicationFailure(error);
  }
}
