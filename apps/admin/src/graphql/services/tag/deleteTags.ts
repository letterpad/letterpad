import { DeleteTagsResponse, MutationDeleteTagsArgs } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { editablePostWhere } from "@/lib/publications";

export const deleteTags = async (
  args: MutationDeleteTagsArgs,
  { session, prisma, publicationAccess }: ResolverContext
): Promise<DeleteTagsResponse> => {
  if (!args.name || !session?.user.id || !publicationAccess) {
    return {
      __typename: "UnAuthorized",
      message: "Incorrect arguments",
    };
  }
  const linkedPosts = await prisma.post.findMany({
    select: {
      id: true,
    },
    where: {
      ...editablePostWhere(publicationAccess, session.user.id),
      tags: {
        some: {
          name: args.name,
        },
      },
    },
  });

  for (let i = 0; i < linkedPosts.length; i++) {
    const { id } = linkedPosts[i];
    await prisma.post.update({
      data: {
        tags: {
          disconnect: {
            name: args.name,
          },
        },
      },
      where: {
        id,
      },
    });
  }

  return {
    __typename: "DeleteTagsResult",
    ok: true,
  };
};
