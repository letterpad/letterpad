import {
  MediaDeleteResponse,
  MutationDeleteMediaArgs,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { editableMediaWhere } from "@/lib/publications";

export const deleteMedia = async (
  args: MutationDeleteMediaArgs,
  { prisma, session, publicationAccess }: ResolverContext
): Promise<MediaDeleteResponse> => {
  if (!session?.user.id || !publicationAccess) {
    return {
      __typename: "UnAuthorized",
      message: "No Auhentication",
    };
  }

  await prisma.upload.deleteMany({
    where: {
      id: {
        in: args.ids,
      },
      ...editableMediaWhere(publicationAccess, session.user.id),
    },
  });

  return {
    __typename: "MediaDeleteResult",
    ok: true,
  };
};
