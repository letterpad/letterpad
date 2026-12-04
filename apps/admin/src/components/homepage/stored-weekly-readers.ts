import { prisma } from "@/lib/prisma";

import { minimumWeeklyReaders } from "./weekly-readers";

export async function getWeeklyArticleReaders() {
  const rows = await prisma.trending.findMany({
    where: {
      updatedAt: { gte: new Date(Date.now() - 48 * 3600_000) },
      views: { gte: minimumWeeklyReaders },
    },
    orderBy: [{ views: "desc" }, { post_id: "asc" }],
    take: 1000,
  });
  const counts: Record<string, number> = {};
  for (const row of rows)
    counts[row.post_id] = Math.max(counts[row.post_id] || 0, row.views);
  return counts;
}
