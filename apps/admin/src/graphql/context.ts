/* eslint-disable no-console */
import { Author, Post, Setting, Tag } from "@prisma/client";
import DataLoader from "dataloader";
import { Like } from "letterpad-graphql";
import { getServerSession as getServerSession1 } from "next-auth";

import { prisma } from "@/lib/prisma";
import { CLIENT_SESSION_COOKIE, readClientSession } from "@/lib/clientSso";

import { SessionData } from "./types";
import { options } from "../pages/api/auth/[...nextauth]";
import {
  findPublicPublication,
  PUBLICATION_HEADER,
  PublicationAccess,
  PublicationIdentity,
  publicationCookieValue,
  resolvePublicationAccess,
} from "@/lib/publications";
import { getHeader } from "../utils/headers";

const isTest = process.env.NODE_ENV === "test";

export const getResolverContext = async (
  request: Request
): Promise<{
  session: { user: SessionData } | null;
  client_author_id: string | null;
  publication: PublicationIdentity | null;
  publicationAccess: PublicationAccess | null;
}> => {
  const authHeader = getHeader(request.headers, "authorization");
  const identifier = getHeader(request.headers, "identifier");
  const publication = await findPublicPublication(
    prisma,
    authHeader,
    identifier
  );
  if (publication) {
    return {
      session: null,
      client_author_id: publication.owner_id,
      publication,
      publicationAccess: null,
    };
  }

  if (!isTest && !authHeader && !identifier) {
    const session = (await getServerSession()) as { user: SessionData } | null;
    if (session?.user?.id) {
      const publicationAccess = await resolvePublicationAccess(
        prisma,
        session.user.id,
        request.headers.get(PUBLICATION_HEADER),
        publicationCookieValue(request.headers.get("cookie"))
      );
      return {
        session,
        client_author_id: null,
        publication: publicationAccess,
        publicationAccess,
      };
    }
  }
  return {
    client_author_id: null,
    session: null,
    publication: null,
    publicationAccess: null,
  };
};

const batchAuthors = async (keys: readonly string[]) => {
  const authors = await prisma?.author.findMany({
    where: { id: { in: [...keys] } },
    include: {
      setting: {
        select: {
          site_url: true,
        },
      },
      membership: {
        select: {
          status: true,
        },
      },
    },
  });

  const authorMap: Record<string, (typeof authors)[0]> = {};

  authors?.forEach((author) => {
    authorMap[author.id] = author;
  });
  return keys.map((key) => authorMap[key]);
};

const batchSettings = async (keys: readonly string[]) => {
  const settings = await prisma?.setting.findMany({
    where: {
      author: {
        id: { in: [...keys] },
      },
    },
  });

  const settingsMap: Record<string, (typeof settings)[0]> = {};

  settings?.forEach((setting) => {
    settingsMap[setting.author_id] = setting;
  });

  return keys.map((key) => settingsMap[key]);
};

const batchPosts = async (keys: readonly string[], fields: (keyof Post)[]) => {
  const posts = await prisma?.post.findMany({
    where: {
      id: { in: [...keys] },
    },
    select: fields.reduce(
      (acc, key) => {
        acc[key] = true;
        return acc;
      },
      {
        title: true,
        id: true,
        author_id: true,
        publication_id: true,
        type: true,
      }
    ),
  });
  const postsMap: Record<string, (typeof posts)[0]> = {};

  posts?.forEach((post) => {
    postsMap[post.id] = post;
  });

  return keys.map((key) => postsMap[key]);
};
const batchLikes = async (keys: readonly string[]) => {
  const result = await prisma.likes.findMany({
    select: {
      post_id: true,
      author: {
        select: {
          avatar: true,
          username: true,
        },
      },
    },
    where: {
      post: {
        id: { in: [...keys] },
      },
    },
  });
  const likesMap: Record<string, { avatar: string; username: string }[]> = {};

  result.forEach((row) => {
    if (!likesMap[row.post_id]) {
      likesMap[row.post_id] = [];
    }
    likesMap[row.post_id].push({
      avatar: row.author.avatar!,
      username: row.author.username!,
    });
  });
  return keys.map((key) => likesMap[key] ?? []);
};
const batchTags = async (keys: readonly string[]) => {
  const tags = await prisma.tag.findMany({
    where: {
      posts: {
        some: { id: { in: [...keys] } },
      },
    },
    select: {
      name: true,
      slug: true,
      likes: true,
      views: true,
      posts: {
        select: {
          id: true,
        },
      },
    },
  });

  const postTags: Record<string, (typeof tags)[0][]> = {};

  tags.forEach((tag) => {
    tag.posts.forEach((post) => {
      if (!postTags[post.id]) {
        postTags[post.id] = [];
      }
      postTags[post.id].push(tag);
    });
  });

  return keys.map((key) => postTags[key] ?? []);
};
const batchFeatured = async (keys: readonly string[]) => {
  const featured = await prisma.featuredWeek.findMany({
    where: {
      post_id: {
        in: [...keys],
      },
    },
  });
  const featuredPosts = {} as Record<string, boolean>;
  featured.forEach((post) => {
    if (!featuredPosts[post.id]) {
      featuredPosts[post.id] = true;
    }
  });
  return keys.map((key) => featuredPosts[key]);
};

const dataLoaderOptions = {
  batchScheduleFn: (callback) => setTimeout(callback, 20),
};

const createDataLoaders = () => ({
  author: new DataLoader<any, Author>(batchAuthors, dataLoaderOptions),
  likes: new DataLoader<any, Like[]>(batchLikes, dataLoaderOptions),
  setting: new DataLoader<any, Setting>(batchSettings, dataLoaderOptions),
  post: (fields: (keyof Partial<Post>)[]) =>
    new DataLoader<Readonly<string>, Partial<Post>>(
      (ids) => batchPosts(ids, fields),
      dataLoaderOptions
    ),
  tagsByPostId: new DataLoader<any, Tag[]>(batchTags, dataLoaderOptions),
  batchFeatured: new DataLoader<any, boolean>(batchFeatured, dataLoaderOptions),
});

export const context = async ({ request }) => {
  const resolverContext = await getResolverContext(request);
  const origin = request.headers.get("origin");
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((item: string) => item.trim())
    .find((item: string) => item.startsWith(`${CLIENT_SESSION_COOKIE}=`))
    ?.slice(CLIENT_SESSION_COOKIE.length + 1);
  const clientSession =
    origin && cookie ? await readClientSession(cookie, origin) : null;

  return {
    ...resolverContext,
    clientSession,
    prisma,
    dataloaders: createDataLoaders(),
  };
};

export type ResolverContext = Awaited<ReturnType<typeof context>>;

export const getServerSession = async () => {
  const session = await getServerSession1(options());
  return session;
};
