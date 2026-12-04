import {
  PostResponse,
  PostStatusOptions,
  QueryPostArgs,
} from "letterpad-graphql";
import { cache } from "react";

import { ResolverContext } from "@/graphql/context";
import { mapPostToGraphql } from "@/graphql/resolvers/mapper";
import { readPostPreview } from "@/lib/post-preview";
import {
  editablePostWhere,
  getPublicationAccess,
  publicationResourceWhere,
} from "@/lib/publications";

const postNotFound = {
  __typename: "NotFound",
  message: "Post was not found",
} as const;

export const getPost = cache(
  async (
    args: QueryPostArgs,
    context: ResolverContext
  ): Promise<PostResponse> => {
    const { prisma, session, publication, publicationAccess } = context;
    if (!args.filters) {
      return {
        __typename: "InvalidArguments",
        message: "Arguments { filters: {...} } are required",
      };
    }
    const { previewHash, id, slug } = args.filters;
    if (!publication) return postNotFound;

    if (previewHash) {
      const preview = readPostPreview(previewHash);
      if (!preview || preview.publicationId !== publication.id)
        return postNotFound;
      const issuer = await getPublicationAccess(
        prisma,
        preview.issuedBy,
        publication.id
      );
      if (!issuer) return postNotFound;
      // An active, authenticated writer can't use a teammate's preview link
      // to read a draft outside their editorial permissions.
      const editor =
        session?.user.id && publicationAccess
          ? editablePostWhere(publicationAccess, session.user.id)
          : {};
      const post = await prisma.post.findFirst({
        where: {
          AND: [editablePostWhere(issuer, preview.issuedBy), editor],
          id: preview.postId,
          status: { not: PostStatusOptions.Trashed },
        },
      });
      if (!post) return postNotFound;
      const mapped = mapPostToGraphql(
        post,
        publicationAccess ? "server" : "client"
      );
      return { ...mapped, html: mapped.html_draft ?? mapped.html ?? "" };
    }

    if (!id && !slug) return postNotFound;
    const where =
      publicationAccess && session?.user.id
        ? editablePostWhere(publicationAccess, session.user.id)
        : {
            ...publicationResourceWhere(publication),
            status: PostStatusOptions.Published,
            banned: false,
          };
    const post = await prisma.post.findFirst({
      where: {
        ...where,
        id: id ?? undefined,
        slug: id ? undefined : slug?.split("/").pop(),
      },
    });
    if (!post) return postNotFound;
    return mapPostToGraphql(post, publicationAccess ? "server" : "client");
  }
);
