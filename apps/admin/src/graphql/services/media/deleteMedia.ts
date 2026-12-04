import { Prisma } from "@prisma/client";
import {
  MediaDeleteResponse,
  MutationDeleteMediaArgs,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import {
  editableMediaWhere,
  publicationResourceWhere,
} from "@/lib/publications";

export const deleteMedia = async (
  args: MutationDeleteMediaArgs,
  { prisma, session, publicationAccess }: ResolverContext
): Promise<MediaDeleteResponse> => {
  if (!session?.user.id || !publicationAccess) {
    return { __typename: "UnAuthorized", message: "No authentication" };
  }

  const where = {
    id: { in: args.ids },
    ...editableMediaWhere(publicationAccess, session.user.id),
  };

  if (publicationAccess.role === "writer") {
    return prisma.$transaction(
      async (transaction) => {
        const uploads = await transaction.upload.findMany({
          where,
          select: { url: true },
        });
        const urls = [
          ...new Set(uploads.map(({ url }) => url).filter(Boolean)),
        ];

        // Batch URL checks so large selections stay within SQLite parameter limits.
        for (let offset = 0; offset < urls.length; offset += 50) {
          const references = await transaction.post.findFirst({
            where: {
              AND: [
                publicationResourceWhere(publicationAccess),
                {
                  OR: urls
                    .slice(offset, offset + 50)
                    .flatMap((url) => [
                      { cover_image: { contains: url } },
                      { html: { contains: url } },
                      { html_draft: { contains: url } },
                      { page_data: { contains: url } },
                    ]),
                },
              ],
            },
            select: { id: true },
          });
          if (references) {
            return {
              __typename: "UnAuthorized",
              message: "A post or page still uses one of these uploads",
            };
          }
        }

        await transaction.upload.deleteMany({ where });
        return { __typename: "MediaDeleteResult", ok: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  await prisma.upload.deleteMany({ where });
  return { __typename: "MediaDeleteResult", ok: true };
};
