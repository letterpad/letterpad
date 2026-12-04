import { Prisma } from "@prisma/client";
import {
  CreatePostResponse,
  MutationCreatePostArgs,
  PostTypes,
} from "letterpad-graphql";

import { report } from "@/components/error";

import { ResolverContext } from "@/graphql/context";
import { mapPostToGraphql } from "@/graphql/resolvers/mapper";
import { slugify } from "@/graphql/resolvers/helpers";
import { getPublicationAccess, PublicationAccess } from "@/lib/publications";

export const createPost = async (
  args: MutationCreatePostArgs,
  {
    prisma,
    session,
    publicationAccess,
  }: {
    prisma: ResolverContext["prisma"];
    session?: { user: { id: string } } | null;
    publicationAccess?: PublicationAccess | null;
  },
  draftHtml?: string
): Promise<CreatePostResponse> => {
  if (!args.data || !session?.user.id) {
    return {
      __typename: "PostError",
      message: "Session not found",
    };
  }

  const access =
    publicationAccess === undefined
      ? await getPublicationAccess(prisma, session.user.id)
      : publicationAccess;
  if (
    !access ||
    (access.role === "writer" && args.data.type === PostTypes.Page)
  ) {
    return {
      __typename: "PostError",
      message: "You cannot create this post in the publication",
    };
  }
  const authorId = session.user.id;
  const dataToUpdate: Prisma.PostCreateInput = {
    html: args.data.html || "",
    html_draft: draftHtml,
    page_data: JSON.stringify({ rows: [] }),
    author: { connect: { id: authorId } },
    publication: { connect: { id: access.id } },
  };

  if (args.data.title) {
    dataToUpdate.title = args.data.title.trim();
  }
  if (args.data.sub_title) {
    dataToUpdate.sub_title = args.data.sub_title.trim();
  }
  if (args.data.cover_image?.src) {
    dataToUpdate.cover_image = args.data.cover_image.src;
  }
  if (args.data.cover_image?.width) {
    dataToUpdate.cover_image_width = args.data.cover_image.width;
  }
  if (args.data.cover_image?.height) {
    dataToUpdate.cover_image_height = args.data.cover_image.height;
  }
  if (args.data.status) {
    dataToUpdate.status = args.data.status;
  }

  if (args.data.type) {
    dataToUpdate.type = args.data.type || PostTypes.Post;
  }
  if (args.data.page_type) {
    dataToUpdate.page_type = args.data.page_type;
  }
  if (args.data.page_data) {
    dataToUpdate.page_data = args.data.page_data;
  }
  if (args.data.tags) {
    dataToUpdate.tags = {
      connectOrCreate: args.data.tags
        .filter((tag) => tag != null)
        .map(({ name, slug }) => ({
          where: { name },
          create: { name, slug },
        })),
    };
  }

  const requestedSlug =
    args.data.slug?.split("/").pop() || args.data.title || undefined;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const newPost = await prisma.$transaction(
        async (transaction) => {
          const slug = await slugify(
            requestedSlug,
            access,
            undefined,
            transaction
          );
          return transaction.post.create({ data: { ...dataToUpdate, slug } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
      return {
        ...mapPostToGraphql(newPost),
        title: args.data.title || "Untitled",
        __typename: "Post",
      };
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2034" ||
        attempt === 3
      ) {
        report.error(error instanceof Error ? error : new Error(String(error)));
        break;
      }
    }
  }
  return {
    __typename: "PostError",
    message: "Unable to create post",
  };
};
