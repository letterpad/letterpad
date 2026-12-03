import { Redis } from "@upstash/redis";

import type { UnsplashCoverPhoto } from "@/components/homepage/cover-photo";
import {
  sumWeeklyViews,
  weeklyViewDates,
} from "@/components/homepage/weekly-views";

let client: Redis;

if (process.env.REDIS_URL && process.env.UPSTASH_REDIS_TOKEN) {
  client = new Redis({
    url: process.env.REDIS_URL!,
    token: process.env.UPSTASH_REDIS_TOKEN!,
  });
}
export type HomepageReview = {
  revision: string;
  status: "approved" | "excluded" | "held";
  reason: string;
};

const homepageReviewsKey = "letterpad:homepage-reviews:v1";

export async function getHomepageCoverPhotos(postIds: string[]) {
  if (!client || !postIds.length) return {};
  return client.hmget<Record<string, UnsplashCoverPhoto>>(
    "letterpad:homepage-covers:v1",
    ...new Set(postIds)
  );
}

const articleViewsKey = (date: string) => `letterpad:article-views:v1:${date}`;

export async function incrementArticleView(postId: string) {
  if (!client) throw new Error("Redis is not configured");
  const key = articleViewsKey(new Date().toISOString().slice(0, 10));
  // Only aggregate counts are stored; no visitor identifiers or cookies.
  await client
    .multi()
    .hincrby(key, postId, 1)
    .expire(key, 9 * 86400)
    .exec();
}

export async function getWeeklyArticleViews() {
  if (!client) return {};
  const pipeline = client.pipeline();
  for (const date of weeklyViewDates()) pipeline.hgetall(articleViewsKey(date));
  const days = await pipeline.exec<Array<Record<string, number> | null>>();
  return sumWeeklyViews(days);
}

export async function getHomepageReviews() {
  return client?.hgetall<Record<string, HomepageReview>>(homepageReviewsKey);
}

export async function saveHomepageReviews(
  reviews: Record<string, HomepageReview>
) {
  if (!client) throw new Error("Redis is not configured");
  await client.hset(homepageReviewsKey, reviews);
}

export const incrementPageViews = async (key: string, value: string) => {
  await client?.sadd(key, value);
};

export const getPageViewsForPost = async (postId: string): Promise<number> => {
  const count = await client?.scard(getKeyForViews("post", postId));
  return count;
};

export const getAllPageViews = async () => {
  const [, keys] = await client?.scan(0, { count: 50, match: "views*" });
  return await Promise.all(
    keys.map((key) => {
      return new Promise<{ key: string; count: number }>(async (resolve) => {
        resolve({ key, count: await client?.scard(key) });
      });
    })
  );
};

export const delAllPageViews = async (...keys) => {
  return await client?.del(...keys);
};

export const queueSubscribeEmails = async (
  postId: string,
  data: Array<any>
) => {
  if (!data.length) return;
  await client?.json.set(getKeyForEmailSubscription(postId), "$", data, {
    nx: true,
  });
};

export const getQueuedSubscriberEmails = async (postId: string) => {
  return await client?.json.get<any>(getKeyForEmailSubscription(postId));
};

export const delQueuedSubscriberEmails = async (...keys) => {
  return await client?.del(...keys);
};

export const getKeyForViews = (type: string, id: string | number) => {
  return `views:${type}:${id}`;
};

export const getKeyForEmailSubscription = (id: string) => {
  return `mail:post:${id}`;
};

type HomepageEvent = "view" | "lead" | "latest" | "recommendation";

function homepageEngagementKey(date: string) {
  return `letterpad:homepage-engagement:v1:${date}`;
}

export async function incrementHomepageEngagement(event: HomepageEvent) {
  if (!client) return;
  const key = homepageEngagementKey(new Date().toISOString().slice(0, 10));
  await client
    .multi()
    .hincrby(key, event, 1)
    .expire(key, 45 * 86400)
    .exec();
}

export async function getHomepageEngagement() {
  if (!client) throw new Error("Redis is not configured");
  const now = Date.now();
  const dates = Array.from({ length: 14 }, (_, index) =>
    new Date(now - (14 - index) * 86400_000).toISOString().slice(0, 10)
  );
  const pipeline = client.pipeline();
  for (const date of dates) pipeline.hgetall(homepageEngagementKey(date));
  const counts =
    await pipeline.exec<Array<Partial<Record<HomepageEvent, number>> | null>>();

  return dates.map((date, index) => {
    const {
      view = 0,
      lead = 0,
      latest = 0,
      recommendation = 0,
    } = counts[index] ?? {};
    return {
      date,
      views: view,
      storyClicks: lead + latest + recommendation,
      lead,
      latest,
      recommendation,
    };
  });
}
