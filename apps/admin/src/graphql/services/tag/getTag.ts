import {
  PostStatusOptions,
  QueryTagArgs,
  TagResponse,
  TagType,
} from "letterpad-graphql";
import { cache } from "react";

import { ResolverContext } from "@/graphql/context";
import {
  editablePostWhere,
  publicationResourceWhere,
} from "@/lib/publications";

export const getTag = cache(
  async (
    args: QueryTagArgs,
    { session, publication, publicationAccess, prisma }: ResolverContext
  ): Promise<TagResponse> => {
    if (!publication) {
      return {
        __typename: "Exception",
        message: "You dont have access to get this resource",
      };
    }

    const tag = await prisma.tag.findFirst({
      where: {
        slug: args.slug,
        posts: {
          some:
            publicationAccess && session?.user.id
              ? editablePostWhere(publicationAccess, session.user.id)
              : {
                  ...publicationResourceWhere(publication),
                  status: PostStatusOptions.Published,
                  banned: false,
                },
        },
      },
    });

    if (tag) {
      return {
        __typename: "Tag",
        ...tag!,
        slug: tag.slug!,
        type: TagType.Tag,
        name: tag.name,
        id: tag.name,
      };
    }
    return {
      __typename: "Exception",
      message: "Tag not found",
    };
  }
);
