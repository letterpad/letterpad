import { BetaAnalyticsDataClient } from "@google-analytics/data";
import { unstable_cache } from "next/cache";

import { prisma } from "@/lib/prisma";

import { getRootUrl } from "@/shared/getRootUrl";

import {
  articleReadersFromReport,
  matchArticleReaders,
} from "./weekly-readers";

export function weeklyReadersReport(property: string) {
  return {
    property: `properties/${property}`,
    // Query the whole period at once. Summing daily user counts would count
    // readers again when they return on another day.
    dateRanges: [{ startDate: "6daysAgo", endDate: "today" }],
    dimensions: [{ name: "hostName" }, { name: "pagePath" }],
    metrics: [{ name: "activeUsers" }],
    dimensionFilter: {
      filter: {
        fieldName: "pagePath",
        stringFilter: { matchType: "BEGINS_WITH" as const, value: "/post/" },
      },
    },
    orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
    limit: 10000,
  };
}

export async function fetchWeeklyArticleReaders(
  property: string,
  rootHost: string
) {
  if (
    !/^\d+$/.test(property) ||
    !process.env.GA_CLIENT_EMAIL ||
    !process.env.GA_PRIVATE_KEY
  )
    return {};
  const client = new BetaAnalyticsDataClient({
    credentials: {
      client_email: process.env.GA_CLIENT_EMAIL,
      private_key: process.env.GA_PRIVATE_KEY,
    },
  });
  try {
    const [report] = await client.runReport(weeklyReadersReport(property), {
      timeout: 10000,
    });
    const readers = articleReadersFromReport(report.rows || []);
    if (!readers.length) return {};
    const articles = await prisma.post.findMany({
      where: { slug: { in: [...new Set(readers.map((row) => row.slug))] } },
      select: {
        id: true,
        slug: true,
        author: {
          select: {
            username: true,
            domain: { select: { name: true, mapped: true } },
          },
        },
      },
    });
    return matchArticleReaders(readers, articles, rootHost);
  } catch {
    // Missing/delayed analytics and outages use the regular discovery feed.
    // Never fall back to the refreshable counters or fabricate popularity.
    return {};
  } finally {
    await client.close();
  }
}

const cachedWeeklyReaders = unstable_cache(
  fetchWeeklyArticleReaders,
  ["homepage-ga-weekly-active-users-v1"],
  { revalidate: 3600 }
);

export function getWeeklyArticleReaders() {
  return cachedWeeklyReaders(
    process.env.GA_PROPERTY_ID || "",
    new URL(getRootUrl()).hostname
  );
}
