import { Prisma } from "@prisma/client";
import { PostStatusOptions, PostTypes } from "letterpad-graphql";

import { prisma } from "@/lib/prisma";
import { getHomepageCoverPhotos, getHomepageReviews } from "@/lib/redis";

import { getRootUrl } from "@/shared/getRootUrl";
import { isPostgresDb } from "@/utils/utils";

import { storyDescription, storyImages } from "./cover-content";
import type { UnsplashCoverPhoto } from "./cover-photo";
import { formatReadingTime } from "./reading-time";
import { buildHomepageRecommendations } from "./recommendations";

const storySelect = {
  id: true,
  title: true,
  slug: true,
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
  const site = setting?.site_url || `https://${username}.${domain}`;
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

async function getNewsroomPick() {
  const endpoint = process.env.NEWSROOM_HOMEPAGE_URL;
  if (!endpoint) return null;

  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" && process.env.NODE_ENV === "production")
      return null;
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(1500),
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    const data = await response.json();
    const updated = Date.parse(data.updatedAt);
    const now = Date.now();
    if (
      data.version !== 1 ||
      !Number.isFinite(updated) ||
      updated > now + 60_000 ||
      updated < now - 36 * 3_600_000 ||
      typeof data.editorPickId !== "string" ||
      !/^[\w-]{1,100}$/.test(data.editorPickId)
    )
      return null;
    return data.editorPickId as string;
  } catch {
    return null;
  }
}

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
  const where = await getHomepageStoryFilter();
  const popularWhere = { ...where, excerpt: { not: "" } };
  const pickPromise = cursor ? Promise.resolve(null) : getNewsroomPick();
  const latestPromise = prisma.post.findMany({
    where,
    select: storySelect,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: latestPageSize + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const popularPromise = cursor
    ? Promise.resolve([])
    : prisma.trending.findMany({
        where: { post: popularWhere },
        orderBy: [{ views: "desc" }, { updatedAt: "desc" }],
        take: 40,
        select: { views: true, post: { select: storySelect } },
      });
  const [latestRows, popularRows, pickId] = await Promise.all([
    latestPromise,
    popularPromise,
    pickPromise,
  ]);
  const coverPhotos = await getHomepageCoverPhotos([
    ...latestRows.map((row) => row.id),
    ...popularRows.map((row) => row.post.id),
    ...(pickId ? [pickId] : []),
  ]).catch(() => null);
  const latest = latestRows
    .slice(0, latestPageSize)
    .map((row) => storyFromRow(row, coverPhotos || {}))
    .filter((story): story is HomepageStory => !!story);
  const newsroomRow = pickId
    ? (latestRows.find(({ id }) => id === pickId) ??
      (await prisma.post.findFirst({
        where: { ...where, id: pickId },
        select: storySelect,
      })))
    : null;
  const newsroomPick =
    newsroomRow && storyFromRow(newsroomRow, coverPhotos || {});
  const lead = cursor ? null : (newsroomPick ?? latest[0] ?? null);
  const visibleIds = new Set([
    ...(lead ? [lead.id] : []),
    ...latest.map(({ id }) => id),
  ]);
  const popular = popularRows.flatMap(({ post, views }) => {
    const story = storyFromRow(post, coverPhotos || {});
    return story ? [{ story, views }] : [];
  });
  const recommendations = buildHomepageRecommendations<HomepageStory>(
    popular,
    visibleIds
  );

  return {
    lead,
    leadIsPick: !!newsroomPick,
    latest: latest.filter(({ id }) => id !== lead?.id),
    recommendations,
    nextCursor:
      latestRows.length > latestPageSize
        ? latestRows[latestPageSize - 1].id
        : null,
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
