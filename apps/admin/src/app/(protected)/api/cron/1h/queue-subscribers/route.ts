import { MailStatus, PostStatusOptions } from "letterpad-graphql";
import { type NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { queueSubscribeEmails } from "@/lib/redis";
import {
  getPublicationAccess,
  getPublicationSiteUrl,
  publicationResourceWhere,
} from "@/lib/publications";

interface Base {
  post_id: string;
  publication_id: string;
  post_author_id: string;
  author_id: string;
  to: string;
  title: string;
  excerpt: string;
  link: string;
  author_name: string;
  site_title: string;
  cover_image: string;
}
interface Subscribers extends Base {
  subscriber_id: number;
  __typename: "Subscribers";
}

interface Followers extends Base {
  follower_name: string;
  __typename: "Followers";
}

type Variables = Subscribers | Followers;

export async function GET(request: NextRequest) {
  if (process.env.LETTERPAD_PREVIEW === "true") {
    return NextResponse.json({ success: false, disabled: true });
  }
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return new Response("Unauthorized", {
      status: 401,
    });
  }

  const publications = await prisma.publication.findMany({
    select: { id: true, name: true, slug: true, owner_id: true },
  });
  const variables: Record<string, Variables[]> = {};

  for (const publication of publications) {
    const [posts, subscribers, setting, siteUrl] = await Promise.all([
      prisma.post.findMany({
        where: {
          ...publicationResourceWhere(publication),
          status: PostStatusOptions.Published,
          mail_status: MailStatus.Active,
        },
        select: {
          id: true,
          title: true,
          slug: true,
          excerpt: true,
          sub_title: true,
          cover_image: true,
          author_id: true,
          author: {
            select: {
              id: true,
              name: true,
              followers: { select: { follower_id: true } },
            },
          },
        },
      }),
      prisma.subscriber.findMany({
        where: {
          ...publicationResourceWhere(publication),
          verified: true,
        },
        select: { id: true, email: true },
      }),
      prisma.setting.findFirst({
        where: publicationResourceWhere(publication),
        select: { site_title: true },
      }),
      getPublicationSiteUrl(prisma, publication),
    ]);

    const followerIds = Array.from(
      new Set(
        posts.flatMap(
          (post) =>
            post.author?.followers.map((follower) => follower.follower_id) ?? []
        )
      )
    );
    const followers = followerIds.length
      ? await prisma.author.findMany({
          select: { email: true, id: true, name: true },
          where: { id: { in: followerIds } },
        })
      : [];
    const followersMap = new Map(
      followers.map((follower) => [follower.id, follower])
    );

    for (const post of posts) {
      const writer = post.author;
      if (!writer?.name) continue;
      const access = await getPublicationAccess(
        prisma,
        post.author_id,
        publication.id
      );
      if (!access) continue;

      if (!variables[post.id]) variables[post.id] = [];
      const common = {
        post_id: post.id,
        publication_id: publication.id,
        post_author_id: writer.id,
        title: post.title,
        author_name: writer.name,
        cover_image: post.cover_image,
        excerpt: post.excerpt || post.sub_title,
        site_title: setting?.site_title || publication.name,
        link: new URL(`/post/${post.slug}`, `${siteUrl}/`).href,
      };

      subscribers.forEach((subscriber) => {
        variables[post.id].push({
          ...common,
          // Unsubscribe ownership stays with the publication owner.
          author_id: publication.owner_id,
          to: subscriber.email,
          subscriber_id: subscriber.id,
          __typename: "Subscribers",
        });
      });

      for (const follower of writer.followers) {
        const followerAuthor = followersMap.get(follower.follower_id);
        if (!followerAuthor) continue;
        variables[post.id].push({
          ...common,
          // Followers and their unsubscribe identity remain writer-specific.
          author_id: writer.id,
          follower_name: followerAuthor.name || "Reader",
          to: followerAuthor.email,
          __typename: "Followers",
        });
      }
    }
  }

  await Promise.all(
    Object.keys(variables).map(async (post_id) => {
      return queueSubscribeEmails(post_id, variables[post_id]);
    })
  );

  return NextResponse.json({ success: true });
}
