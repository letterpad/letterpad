import { MapResult } from "graphql-fields-list";
import {
  PostResponse,
  PostStatusOptions,
  QueryLetterpadLatestPostArgs,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { mapPostToGraphql } from "@/graphql/resolvers/mapper";

export const getLetterpadLatestPost = async (
  args: QueryLetterpadLatestPostArgs,
  { prisma }: ResolverContext,
  fields: MapResult
): Promise<PostResponse> => {
  if (!args.filters) {
    return {
      __typename: "InvalidArguments",
      message: "No object for `filters` provided as arguments",
    };
  }

  const { slug, username } = args.filters;

  if (username) {
    const author = await prisma.author.findUnique({
      where: { username },
    });
    if (!author) {
      return {
        __typename: "NotFound",
        message: "Author not found",
      };
    }

    const post = await prisma.post.findFirst({
      where: {
        slug,
        status: PostStatusOptions.Published,
        banned: false,
        author: {
          id: author.id,
        },
      },
    });
    if (post) {
      return mapPostToGraphql(post, "client");
    }
  }

  return { __typename: "NotFound", message: "Post not found" };
};
