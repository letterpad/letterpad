import {
  CommenterResolvers,
  MutationResolvers,
  QueryResolvers,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { interactionPostWhere } from "@/lib/publication-interactions";

import { convertNotificationMetaIn } from "./utils/dbTypeCheck";

const Commenter: CommenterResolvers<ResolverContext> = {
  username: async ({ id, username }, _args, { prisma }) => {
    if (username?.trim()) return username;

    // Older SSO profiles can be created before a user picks a username.
    // Give commenters a stable handle and persist it so the required GraphQL
    // field remains valid for both existing and new comments.
    const fallback = `reader-${id.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    try {
      await prisma.author.updateMany({
        where: { id, username: username ?? null },
        data: { username: fallback },
      });
    } catch {
      // A concurrent profile update or existing handle is resolved below.
    }

    const author = await prisma.author.findUnique({
      where: { id },
      select: { username: true },
    });
    return author?.username?.trim() || fallback;
  },
};

const Query: QueryResolvers<ResolverContext> = {
  async comments(_root, args, context) {
    const { prisma } = context;
    if (!await prisma.post.findFirst({ where: { AND: [{ id: args.post_id }, interactionPostWhere(context)] }, select: { id: true } })) return [];
    const comments = await prisma.comment.findMany({
      where: {
        post: {
          id: args.post_id,
        },
        parent_id: null,
      },
      include: {
        replies: {
          include: {
            author: true,
          },
        },
        author: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
    return comments;
  },
};

const Mutation: MutationResolvers<ResolverContext> = {
  async deleteComment(_root, { comment_id }, context) {
    const { prisma } = context;
    const session = context.session ?? context.clientSession;
    if (!session?.user.id) {
      return false;
    }

    const result = await prisma.comment.deleteMany({ where: {
      id: comment_id, author_id: session.user.id, replies: { none: {} },
      post: interactionPostWhere(context),
    } });
    return result.count > 0;
  },
  async createComment(
    _root,
    { parent_id, content, post_id },
    context
  ) {
    const { prisma, session: adminSession, clientSession } = context;
    const session = adminSession ?? clientSession;
    if (!session?.user.id) {
      return {
        __typename: "CommentError",
        message: "You must be logged in to comment",
      };
    }
    const visible = await prisma.post.findFirst({ where: { AND: [{ id: post_id }, interactionPostWhere(context)] }, select: { id: true } });
    if (!visible || !content.trim()) return { __typename: "CommentError", message: "Post unavailable or comment empty" };
    if (parent_id && !await prisma.comment.findFirst({ where: { id: parent_id, post_id }, select: { id: true } })) {
      return { __typename: "CommentError", message: "Reply must belong to this post" };
    }
    const parent = parent_id
      ? {
          connect: {
            id: parent_id,
          },
        }
      : {};

    const createdComment = await prisma.comment.create({
      data: {
        post: {
          connect: {
            id: post_id,
          },
        },
        content: content,
        parent,
        author: {
          connect: {
            id: session.user.id,
          },
        },
      },
    });

    const [comment, existingPost] = await Promise.all([
      prisma.comment.findUnique({
        where: {
          id: createdComment.id,
        },
        include: {
          replies: {
            include: {
              author: true,
            },
          },
          author: true,
        },
      }),
      prisma.post.findUnique({
        where: {
          id: post_id,
        },
        include: {
          author: true,
          comments: {
            where: {
              NOT: {
                author: {
                  id: session.user.id,
                },
              },
            },
          },
        },
      }),
    ]);

    if (existingPost?.comments) {
      await Promise.all(
        existingPost.comments.map((participant) => {
          return prisma.notifications.create({
            data: {
              author_id: participant.author_id,
              meta: convertNotificationMetaIn({
                __typename: "CommentNewMeta",
                commenter_avatar: session.user.avatar,
                commenter_name: session.user.username,
                commenter_username: session.user.username,
                post_id: existingPost.id,
                post_slug: existingPost.slug,
                post_title: existingPost.title,
                post_author_username: existingPost.author?.username,
              }),
            },
          });
        })
      );
    }

    if (!comment) {
      return {
        __typename: "CommentError",
        message: "Comment not found",
      };
    }

    return {
      ...comment,
      __typename: "Comment",
    };
  },

  async updateComment(_root, args, context) {
    const { prisma } = context;
    const session = context.session ?? context.clientSession;
    if (!session?.user.id) {
      return {
        __typename: "CommentError",
        message: "You must be logged in to comment",
      };
    }
    const updatedComment = await prisma.comment.updateMany({
      where: { id: args.comment_id, author_id: session.user.id, post: interactionPostWhere(context) },
      data: {
        content: args.content,
      },
    });
    if (!updatedComment.count) return { __typename: "CommentError", message: "Comment unavailable" };
    const comment = await prisma.comment.findUnique({
      where: {
        id: args.comment_id,
      },
      include: {
        replies: {
          include: {
            author: true,
          },
        },
        author: true,
      },
    });

    if (!comment) {
      return {
        __typename: "CommentError",
        message: "Comment not found",
      };
    }

    return { ...comment, __typename: "Comment" };
  },
};
export default { Query, Mutation, Commenter };
