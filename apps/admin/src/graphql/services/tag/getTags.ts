import { Prisma } from "@prisma/client";
import {
  PostStatusOptions,
  QueryTagsArgs,
  TagsResponse,
  TagType,
} from "letterpad-graphql";
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import {
  editablePostWhere,
  publicationResourceWhere,
} from "@/lib/publications";

import { ResolverContext } from "@/graphql/context";
import logger from "@/shared/logger";

export const getTags = cache(
  async (
    args: QueryTagsArgs,
    { session, publication, publicationAccess, prisma }: ResolverContext
  ): Promise<TagsResponse> => {
    if (!publication) {
      return {
        __typename: "UnAuthorized",
        message: "Missing or invalid token or session",
      };
    }

    const postScope =
      publicationAccess && session?.user.id
        ? editablePostWhere(publicationAccess, session.user.id)
        : { ...publicationResourceWhere(publication), banned: false };
    const status =
      args.filters?.active || !publicationAccess
        ? PostStatusOptions.Published
        : undefined;
    if (args.filters?.search) {
      const tags = await prisma.tag.findMany({
        orderBy: {
          name: "asc",
        },
        where: {
          posts: { some: { ...postScope, status } },
          name: {
            contains: args.filters.search,
          },
        },
        take: 20,
      });
      return {
        __typename: "TagsNode",
        rows: tags.map((tag) => ({
          ...tag,
          slug: tag.slug!,
          type: TagType.Tag,
          name: tag.name,
          id: tag.name,
        })),
      };
    }

    try {
      const rows = await getTagsLinkedWithPosts({
        name: args.filters?.name ?? undefined,
        postScope,
        status,
      });

      return {
        __typename: "TagsNode",
        rows,
      };
    } catch (e: any) {
      logger.error(e);
    }
    return {
      __typename: "UnAuthorized",
      message: "Missing or invalid token or session",
    };
  }
);

export async function getTagsLinkedWithPosts({
  name,
  id,
  status,
  postScope,
}: {
  name?: string;
  id?: string;
  postScope?: Prisma.PostWhereInput;
  status?: PostStatusOptions;
}) {
  const tags = await prisma.tag.findMany({
    where: {
      name,
      posts: {
        some: {
          ...postScope,
          author_id: id ?? postScope?.author_id,
          status,
        },
      },
    },
    select: {
      name: true,
      slug: true,
      likes: true,
      views: true,
      posts: {
        where: { ...postScope, author_id: id ?? postScope?.author_id, status },
        select: {
          id: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });
  const rows = tags.map((tag) => ({
    ...tag,
    slug: tag.slug!,
    type: TagType.Tag,
    name: tag.name,
    id: tag.name,
  }));

  return rows;
}
