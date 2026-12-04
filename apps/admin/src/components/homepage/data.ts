import { Prisma } from "@prisma/client";
import { PostStatusOptions, PostTypes } from "letterpad-graphql";

import { prisma } from "@/lib/prisma";
import { getHomepageCoverPhotos, getHomepageReviews } from "@/lib/redis";

import { getRootUrl } from "@/shared/getRootUrl";
import { isPostgresDb } from "@/utils/utils";

import { storyDescription, storyImages } from "./cover-content";
import type { UnsplashCoverPhoto } from "./cover-photo";
import { formatReadingTime } from "./reading-time";
import { getWeeklyArticleReaders } from "./stored-weekly-readers";
import { rankWeeklyIds } from "./weekly-readers";

const storySelect = {
  id: true,
  title: true,
  slug: true,
  publication: {
    select: { setting: { select: { site_url: true } } },
  },
  author: {
    select: {
      id: true,
      name: true,
      favourite: true,
      username: true,
      setting: { select: { site_url: true } },
    },
  },
  sub_title: true,
  excerpt: true,
  reading_time: true,
  cover_image: true,
  html: true,
  publishedAt: true,
} satisfies Prisma.PostSelect;

export const publicStories = {
  status: PostStatusOptions.Published,
  type: PostTypes.Post,
  banned: false,
  exclude_from_home: false,
  slug: { not: "" },
  html: { not: "" },
  NOT: [{ title: "" }, { title: "Coming Soon" }],
} satisfies Prisma.PostWhereInput;

type StoryRow = Prisma.PostGetPayload<{ select: typeof storySelect }>;

function pageUrl(value: string, base?: string) {
  try {
    const url = new URL(value, base);
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    return;
  }
}

function storyFromRow(
  row: StoryRow,
  coverPhotos: Record<string, UnsplashCoverPhoto> = {}
) {
  if (!row.author || !row.publishedAt) return null;
  const { id: authorId, name, username, favourite, setting } = row.author;
  const domain = new URL(getRootUrl()).host;
  const site = row.publication?.setting?.site_url || setting?.site_url || `https://${username}.${domain}`;
  const baseUrl = pageUrl(
    /^https?:\/\//i.test(site) ? site : `https://${site}`
  );
  if (!baseUrl) return null;
  const url = pageUrl(`/post/${encodeURIComponent(row.slug)}`, baseUrl);
  if (!url) return null;
  const rawCover = row.cover_image?.trim();
  const cover =
    rawCover && !/\/blog-images\/ai-generated-homepage\//i.test(rawCover)
      ? rawCover
      : undefined;

  return {
    id: row.id,
    title: row.title,
    url,
    cover: cover ? pageUrl(cover, getRootUrl()) : undefined,
    photo: coverPhotos[row.id] || undefined,
    images: storyImages(cover || "", row.html, baseUrl),
    description: storyDescription(row.sub_title, row.excerpt, row.html),
    author: name || username,
    authorId,
    favourite,
    authorHref: `/@${encodeURIComponent(username)}`,
    readingTime: formatReadingTime(row.reading_time),
    publishedAt: row.publishedAt,
  };
}

export type HomepageStory = NonNullable<ReturnType<typeof storyFromRow>>;

const latestPageSize = 10;

async function getHomepageStoryFilter(): Promise<Prisma.PostWhereInput> {
  const published = { ...publicStories, publishedAt: { lte: new Date() } };
  const reviews = await getHomepageReviews().catch(() => null);
  if (!reviews) return published;

  const approved = Object.entries(reviews)
    .filter(([, review]) => review.status === "approved")
    .sort(([, a], [, b]) => b.revision.localeCompare(a.revision))
    .slice(0, 500)
    .map(([id, review]) => ({
      id,
      updatedAt: review.revision ? new Date(review.revision) : null,
    }));
  const reviewed: Prisma.PostWhereInput = { ...published, OR: approved };
  // Keep the feed populated while the initial review builds a supply of stories.
  if (
    approved.length >= 14 &&
    (await prisma.post.count({ where: reviewed })) >= 14
  ) {
    return reviewed;
  }
  return {
    ...published,
    id: {
      notIn: Object.entries(reviews)
        .filter(([, review]) => review.status !== "approved")
        .map(([id]) => id),
    },
  };
}

export async function getHomepageStories(cursor?: string) {
  const [where, readers] = await Promise.all([
    getHomepageStoryFilter(),
    cursor
      ? Promise.resolve({} as Record<string, number>)
      : getWeeklyArticleReaders().catch(() => ({}) as Record<string, number>),
  ]);
  const rankedIds = rankWeeklyIds(readers);
  const eligible = rankedIds.length
    ? await prisma.post.findMany({
        where: { AND: [where, { id: { in: rankedIds } }] },
        select: { id: true },
      })
    : [];
  const eligibleIds = new Set(eligible.map((post) => post.id));
  const topIds = rankedIds.filter((id) => eligibleIds.has(id)).slice(0, 6);
  const [latestRows, rankedRows] = await Promise.all([
    prisma.post.findMany({
      where,
      select: storySelect,
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: latestPageSize + (cursor ? 0 : 6) + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
    topIds.length
      ? prisma.post.findMany({
          where: { AND: [where, { id: { in: topIds } }] },
          select: storySelect,
        })
      : Promise.resolve([]),
  ]);
  const photos = await getHomepageCoverPhotos([
    ...latestRows.map((row) => row.id),
    ...rankedRows.map((row) => row.id),
  ]).catch(() => null);
  const rankedById = new Map(rankedRows.map((row) => [row.id, row]));
  const ranked = topIds.flatMap((id) => {
    const row = rankedById.get(id);
    if (!row) return [];
    const story = storyFromRow(row, photos || {});
    return story ? [{ ...story, readers: readers[id] }] : [];
  });
  const fresh = latestRows
    .map((row) => storyFromRow(row, photos || {}))
    .filter((story): story is HomepageStory => !!story);
  const gridIsRanked = ranked.length === 6;
  const gridStories = cursor ? [] : gridIsRanked ? ranked : fresh.slice(0, 6);
  const gridIds = new Set(gridStories.map((story) => story.id));
  const remaining = fresh.filter((story) => !gridIds.has(story.id));
  const latest = remaining.slice(0, latestPageSize);
  return {
    gridStories,
    gridIsRanked,
    latest,
    nextCursor:
      remaining.length > latestPageSize ? (latest.at(-1)?.id ?? null) : null,
  };
}

export async function searchHomepageStories(query: string) {
  const term = typeof query === "string" ? query.trim().slice(0, 120) : "";
  if (term.length < 2) return [];
  const match = {
    contains: term,
    ...(isPostgresDb() ? { mode: "insensitive" as const } : {}),
  };
  const rows = await prisma.post.findMany({
    where: {
      ...publicStories,
      publishedAt: { lte: new Date() },
      OR: [{ title: match }, { excerpt: match }],
    },
    select: storySelect,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: 12,
  });
  return rows
    .map((row) => storyFromRow(row))
    .filter((story): story is HomepageStory => !!story);
}
