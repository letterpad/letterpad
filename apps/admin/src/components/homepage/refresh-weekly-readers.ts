import { prisma } from "@/lib/prisma";

import { getRootUrl } from "@/shared/getRootUrl";

import { fetchWeeklyArticleReaders } from "./ga-weekly-readers";
import { rankWeeklyIds } from "./weekly-readers";

export async function refreshWeeklyArticleReaders() {
  // Query GA before changing the snapshot. An error keeps the previous result;
  // a successful empty report clears it. Editorial featured posts are untouched.
  const counts = await fetchWeeklyArticleReaders(
    process.env.GA_PROPERTY_ID || "",
    new URL(getRootUrl()).hostname
  );
  const data = rankWeeklyIds(counts)
    .slice(0, 1000)
    .map((id) => ({
      post_id: id,
      // Existing score column: seven-day active users, not raw page views.
      views: counts[id],
    }));
  await prisma.$transaction(async (transaction) => {
    await transaction.trending.deleteMany({});
    if (data.length) await transaction.trending.createMany({ data });
  });
  return { stories: data.length };
}
