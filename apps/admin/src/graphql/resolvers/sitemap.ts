import { PostStatusOptions, QueryResolvers } from "letterpad-graphql";

import { prisma } from "@/lib/prisma";

import { ResolverContext } from "@/graphql/context";
import {
  defaultPublicationSiteUrl,
  getPublicationSiteUrl,
  publicationResourceWhere,
} from "@/lib/publications";

const Query: QueryResolvers<ResolverContext> = {
  feed: async (_root, _args, { publication, prisma }) => {
    if (!publication)
      return { __typename: "FeedError", message: "Author Id not found" };
    const setting = await prisma.setting.findFirst({
      where: publicationResourceWhere(publication),
    });
    if (!setting)
      return { __typename: "FeedError", message: "Author not found" };
    const siteUrl = await getPublicationSiteUrl(prisma, publication);
    const posts = await prisma.post.findMany({
      select: {
        updatedAt: true,
        publishedAt: true,
        title: true,
        slug: true,
        type: true,
        excerpt: true,
        author: {
          select: {
            name: true,
          },
        },
        tags: {
          select: {
            name: true,
          },
        },
      },
      where: {
        ...publicationResourceWhere(publication),
        status: PostStatusOptions.Published,
        banned: false,
      },
      orderBy: { updatedAt: "desc" },
    });

    const rows = posts.map((post) => ({
      guid: `${siteUrl}/${post.type}/${post.slug}`,
      link: `${siteUrl}/${post.type}/${post.slug}`,
      title: post.title,
      description: post.excerpt,
      pubDate: new Date(
        post.publishedAt || post.updatedAt || new Date()
      ).toISOString(),
      author: `${setting?.site_email} (${post?.author?.name})`,
      categories: post.tags.map((tag) => tag.name),
    }));

    return { message: "", rows, __typename: "Feed" };
  },
  sitemaps: async (_root, _args) => {
    const publications = await prisma.publication.findMany({
      include: {
        owner: { select: { last_seen: true } },
        setting: { select: { site_url: true } },
      },
    });
    const rows = publications.map(({ slug, setting, owner }) => ({
      route: `${setting?.site_url?.replace(/\/$/, "") || defaultPublicationSiteUrl(slug)}/sitemap.xml`,
      lastmod: (owner.last_seen ?? new Date()).toISOString(),
      priority: 1,
      changefreq: "daily",
    }));
    return { message: "", rows, __typename: "SiteMapList" };
  },
  sitemap: async (_root, _args, { publication, prisma }) => {
    if (!publication)
      return { __typename: "SiteMapError", message: "Author Id not found" };
    const setting = await prisma.setting.findFirst({
      where: publicationResourceWhere(publication),
    });
    if (!setting)
      return { __typename: "SiteMapError", message: "Author not found" };

    const siteUrl = await getPublicationSiteUrl(prisma, publication);
    const posts = await prisma.post.findMany({
      select: {
        updatedAt: true,
        title: true,
        slug: true,
        type: true,
      },
      where: {
        ...publicationResourceWhere(publication),
        status: PostStatusOptions.Published,
        banned: false,
      },
      orderBy: { updatedAt: "desc" },
    });

    const rows = posts.map((post) => ({
      route: `${siteUrl}/${post.type}/${post.slug}`,
      lastmod: new Date(post.updatedAt || "").toISOString(),
      priority: 0.8,
      changefreq: "daily",
    }));

    if (setting.show_tags_page) {
      rows.push({
        route: `${siteUrl}/tags`,
        lastmod: new Date().toISOString(),
        priority: 0.8,
        changefreq: "monthly",
      });
    }
    rows.push({
      route: `${siteUrl}`,
      lastmod: new Date().toISOString(),
      priority: 1,
      changefreq: "always",
    });

    return { message: "", rows, __typename: "SiteMapList" };
  },
};
export default { Query };
