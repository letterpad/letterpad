import { Prisma } from "@prisma/client";
import { MediaResponse, QueryMediaArgs } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { editableMediaWhere } from "@/lib/publications";

export const getMedia = async (
  args: QueryMediaArgs,
  { prisma, session, publicationAccess }: ResolverContext
): Promise<MediaResponse> => {
  if (!session?.user.id || !publicationAccess) {
    return {
      __typename: "UnAuthorized",
      message: "",
    };
  }

  const { id, cursor } = args.filters ?? {};
  const limit = args.filters?.limit ?? 40;
  const page = args.filters?.page ?? 1;

  const condition: Prisma.UploadFindManyArgs = {
    where: {
      ...editableMediaWhere(publicationAccess, session.user.id),
      id: id ?? undefined,
    },
    take: limit,
    orderBy: {
      createdAt: "desc",
    },
    cursor: cursor
      ? {
          id: cursor,
        }
      : undefined,
    skip: (page - 1) * limit,
  };
  const result = await prisma.upload.findMany(condition);

  return {
    __typename: "MediaNode",
    rows: result,
    count: await prisma.upload.count({
      where: condition.where,
    }),
  };
};
