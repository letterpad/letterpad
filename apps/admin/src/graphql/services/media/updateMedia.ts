import {
  MediaUpdateResponse,
  MutationUpdateMediaArgs,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { editableMediaWhere } from "@/lib/publications";

export const updateMedia = async (
  args: MutationUpdateMediaArgs,
  { prisma, session, publicationAccess }: ResolverContext
): Promise<MediaUpdateResponse> => {
  if (!session?.user.id || !publicationAccess) {
    return {
      __typename: "UnAuthorized",
      message: "No Auhentication",
    };
  }

  const { id, description, name } = args.data;
  const result = await prisma.upload.updateMany({
    data: { description: description ?? undefined, name: name ?? undefined },
    where: { ...editableMediaWhere(publicationAccess, session.user.id), id },
  });
  return {
    __typename: "MediaUpdateResult",
    ok: result.count > 0,
  };
};
