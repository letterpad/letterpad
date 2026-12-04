import { Prisma } from "@prisma/client";
import {
  MutationUpdatePostArgs,
  PostStatusOptions,
  PostTypes,
  Role,
  UpdatePostResponse,
} from "letterpad-graphql";
import { revalidateTag } from "next/cache";

import { mail } from "@/lib/mail";
import {
  editablePostWhere,
  getPublicationAccess,
  getPublicationSiteUrl,
  PublicationAccess,
} from "@/lib/publications";

import { report } from "@/components/error";

import { ResolverContext } from "@/graphql/context";
import { slugify } from "@/graphql/resolvers/helpers";
import { mapPostToGraphql } from "@/graphql/resolvers/mapper";
import { convertNotificationMetaIn } from "@/graphql/resolvers/utils/dbTypeCheck";
import { formatHtml } from "@/graphql/resolvers/utils/formatHtml";
import { getCoverImageAttrs } from "@/graphql/resolvers/utils/getImageAttrs";
import { updateMenuOnTitleChange } from "@/graphql/resolvers/utils/updateMenuOnTitleChange";
import { submitSitemap } from "@/shared/submitSitemap";
import { textToSlug } from "@/utils/slug";

export const updatePost = async (
  args: MutationUpdatePostArgs,
  {
    prisma,
    session,
    publicationAccess,
  }: {
    prisma: ResolverContext["prisma"];
    session?: {
      user: { id: string; username?: string; avatar?: string };
    } | null;
    publicationAccess?: PublicationAccess | null;
  }
): Promise<UpdatePostResponse> => {
  if (!session?.user.id) {
    return {
      __typename: "PostError",
      message: "Authentication failed",
    };
  }
  try {
    if (!args.data) {
      return {
        __typename: "PostError",
        message: "No arguments to create a post",
      };
    }
    const authorId = session.user.id;
    if (typeof args.data.banned === "boolean") {
      const admin = await prisma.author.findFirst({
        where: { id: authorId, role: { name: Role.Admin } },
        select: { id: true },
      });
      if (!admin)
        return {
          __typename: "PostError",
          message: "Only a platform administrator can moderate posts",
        };
      const post = await prisma.post.update({
        data: { banned: args.data.banned },
        where: { id: args.data.id },
      });
      revalidateDiscoveryFeeds();
      return mapPostToGraphql(post);
    }
    const access =
      publicationAccess === undefined
        ? await getPublicationAccess(prisma, authorId)
        : publicationAccess;
    if (
      !access ||
      (access.role === "writer" && args.data.type === PostTypes.Page)
    ) {
      return {
        __typename: "PostError",
        message: "You cannot update this post in the publication",
      };
    }
    const postWhere = {
      ...editablePostWhere(access, authorId),
      id: args.data.id,
    };
    const existingPost = await prisma.post.findFirst({ where: postWhere });

    if (!existingPost) {
      return {
        __typename: "PostError",
        message: "Current post not found to update",
      };
    }

    const isFirstPublish =
      args.data.status === PostStatusOptions.Published &&
      existingPost.status !== PostStatusOptions.Published;

    const nowPublished = args.data.status === PostStatusOptions.Published;

    const author = await prisma.author.findFirst({
      where: { id: existingPost.author_id },
    });
    if (!author) {
      return {
        __typename: "PostError",
        message: "No Author found",
      };
    }

    const newPostArgs: Prisma.PostUpdateArgs = {
      data: {},
      where: postWhere,
    };
    if (
      args.data.status === PostStatusOptions.Trashed &&
      existingPost.status === PostStatusOptions.Trashed
    ) {
      // permanently delete the post
      await prisma.post.delete({
        where: postWhere,
      });
      return {
        __typename: "PostTrashed",
        message: "Post deleted successfully",
      };
    }
    if (args.data.title?.trim() || args.data.title === "") {
      newPostArgs.data.title = args.data.title.trim();
    }
    if (args.data.sub_title?.trim() || args.data.sub_title === "") {
      newPostArgs.data.sub_title = args.data.sub_title.trim();
    }
    if (args.data.excerpt?.trim() || args.data.excerpt === "") {
      newPostArgs.data.excerpt = args.data.excerpt.trim();
    }
    if (args.data.status) {
      newPostArgs.data.status = args.data.status;
    }
    if (typeof args.data.featured !== "undefined") {
      newPostArgs.data.featured = args.data.featured!;
    }
    if (args.data.type) {
      newPostArgs.data.type = args.data.type;
    }
    if (typeof args.data.exclude_from_home !== "undefined") {
      newPostArgs.data.exclude_from_home = args.data.exclude_from_home!;
    }
    if (args.data.mail_status) {
      newPostArgs.data.mail_status = args.data.mail_status;
    }
    if (args.data.page_type) {
      newPostArgs.data.page_type = args.data.page_type;
    }
    if (args.data.page_data) {
      newPostArgs.data.page_data = args.data.page_data;
    }
    if (args.data.cover_image) {
      const img = await getCoverImageAttrs(args.data.cover_image);
      newPostArgs.data.cover_image = img.cover_image;
      newPostArgs.data.cover_image_width = img.cover_image_width;
      newPostArgs.data.cover_image_height = img.cover_image_height;
    }
    if (args.data.stats) {
      newPostArgs.data.stats = JSON.stringify({
        ...args.data.stats,
      });
    }
    const requestedSlug =
      args.data.slug?.split("/").pop() ||
      (args.data.title && existingPost.slug.startsWith("untitled")
        ? args.data.title.trim()
        : null);
    if (args.data.createdAt) {
      if (new Date(args.data.createdAt) > new Date()) {
        return {
          __typename: "PostError",
          message: "You cannot set a future date",
        };
      }
      newPostArgs.data.createdAt = args.data.createdAt;
    }
    if (args.data.publishedAt) {
      if (new Date(args.data.publishedAt) > new Date()) {
        return {
          __typename: "PostError",
          message: "You cannot set a future date",
        };
      }
      if (
        existingPost.createdAt &&
        existingPost.createdAt > new Date(args.data.publishedAt)
      ) {
        return {
          __typename: "PostError",
          message: "Published date cannot be before the created date",
        };
      }
      newPostArgs.data.publishedAt = args.data.publishedAt;
    }

    if (args.data.html_draft) {
      newPostArgs.data.html_draft = args.data.html_draft;
      newPostArgs.data.reading_time =
        Math.ceil((args.data.stats?.words ?? 200) / 200) + "" ?? "2";
    }

    if (
      nowPublished ||
      (existingPost.status === PostStatusOptions.Published &&
        args.data.html_draft !== undefined)
    ) {
      newPostArgs.data.html = await formatHtml(
        args.data.html_draft ?? existingPost.html_draft ?? ""
      );
    }

    if (isFirstPublish) {
      newPostArgs.data.publishedAt = new Date();
    }

    newPostArgs.data.updatedAt = new Date();
    if (args.data.tags) {
      newPostArgs.data.tags = {
        set: [],
        connectOrCreate: args.data.tags
          .filter((tag) => tag != null)
          .map(({ name, slug }) => {
            return {
              create: { name, slug },
              where: { name },
            };
          }),
      };
    }
    const updatedPost = requestedSlug
      ? await updatePostSlug(
          prisma,
          newPostArgs,
          textToSlug(requestedSlug),
          access,
          existingPost.id
        )
      : await prisma.post.update(newPostArgs);

    if (existingPost.status === PostStatusOptions.Published || nowPublished) {
      revalidateDiscoveryFeeds();
      revalidateTag("categories");
    }
    if (!author.first_post_published && nowPublished) {
      await prisma.author.update({
        data: { first_post_published: true },
        where: { id: author.id },
      });
    }

    await updateMenuOnTitleChange({
      publication: access,
      isPage: updatedPost.type === PostTypes.Page,
      prevOriginalName: existingPost.title,
      originalName: updatedPost.title,
      slug: updatedPost.slug,
    });

    if (isFirstPublish) {
      const siteUrl = await getPublicationSiteUrl(prisma, access);
      submitSitemap(`${siteUrl}/sitemap.xml`);
      const followers = await prisma.follows.findMany({
        where: {
          following_id: author.id,
        },
      });

      await Promise.all(
        followers.map((follower) => {
          return prisma.notifications.create({
            data: {
              author_id: follower.follower_id,
              meta: convertNotificationMetaIn({
                __typename: "PostNewMeta",
                author_avatar: author.avatar ?? "",
                author_name: author.name ?? author.username ?? "",
                author_username: author.username ?? "",
                post_id: existingPost.id,
                post_slug: existingPost.slug,
                post_title: existingPost.title,
              }),
            },
          });
        })
      );

      try {
        await mail(
          {
            from: `"Letterpad" <admin@letterpad.app>`,
            replyTo: `"Admin" <admin@letterpad.app>`,
            to: `admin@letterpad.app`,
            subject: `New post published - ${existingPost.title}`,
            html: `<p>Hi,</p><p>A new post has been published on your blog. <a href="${siteUrl}/post/${updatedPost.slug}">Click here</a> to view the post.</p><p>Regards,<br/>Letterpad</p>`,
          },
          false
        );
      } catch (e) {
        // eslint-disable-next-line no-console
        console.log(e);
      }
    }
    return {
      ...mapPostToGraphql(updatedPost),
    };
  } catch (e: any) {
    report.error(e);
    return {
      __typename: "PostError",
      message: e.message,
    };
  }
};

async function updatePostSlug(
  prisma: ResolverContext["prisma"],
  args: Prisma.PostUpdateArgs,
  requestedSlug: string,
  publication: PublicationAccess,
  postId: string
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(
        async (transaction) => {
          const slug = await slugify(
            requestedSlug,
            publication,
            postId,
            transaction
          );
          return transaction.post.update({
            ...args,
            data: { ...args.data, slug },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2034" ||
        attempt === 3
      )
        throw error;
    }
  }
}

function revalidateDiscoveryFeeds() {
  revalidateTag("letterpadLatestPosts");
  revalidateTag("featuredPosts");
  revalidateTag("trendingPosts");
}
