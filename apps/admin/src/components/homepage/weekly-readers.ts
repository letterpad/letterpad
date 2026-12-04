export const minimumWeeklyReaders = 5;

export type ArticleReaders = { host: string; slug: string; readers: number };
type AnalyticsRow = {
  dimensionValues?: Array<{ value?: string | null }> | null;
  metricValues?: Array<{ value?: string | null }> | null;
};
type Article = {
  id: string;
  slug: string;
  author: {
    username: string;
    domain?: { name: string; mapped: boolean } | null;
  } | null;
};

function normalizedHost(host: string) {
  return host.toLowerCase().replace(/^www\./, "");
}

export function articleReadersFromReport(
  rows: AnalyticsRow[]
): ArticleReaders[] {
  return rows.flatMap((row) => {
    const host = row.dimensionValues?.[0]?.value || "";
    const path = row.dimensionValues?.[1]?.value || "";
    const readers = Number(row.metricValues?.[0]?.value);
    const match = /^\/post\/([^/?#]+)\/?$/.exec(path);
    if (
      !/^[a-zA-Z0-9.-]+$/.test(host) ||
      !match ||
      !Number.isSafeInteger(readers) ||
      readers < minimumWeeklyReaders
    )
      return [];
    try {
      return [
        {
          host: normalizedHost(host),
          slug: decodeURIComponent(match[1]),
          readers,
        },
      ];
    } catch {
      return [];
    }
  });
}

export function matchArticleReaders(
  rows: ArticleReaders[],
  articles: Article[],
  rootHost: string
) {
  const counts: Record<string, number> = {};
  const bySlug = new Map<string, Article[]>();
  for (const article of articles) {
    const matches = bySlug.get(article.slug) || [];
    matches.push(article);
    bySlug.set(article.slug, matches);
  }
  for (const row of rows) {
    for (const article of bySlug.get(row.slug) || []) {
      if (!article.author) continue;
      const { username, domain } = article.author;
      const hosts = [`${username}.${rootHost}`];
      if (domain?.mapped) hosts.push(domain.name);
      if (!hosts.some((host) => normalizedHost(host) === row.host)) continue;
      // The same person may visit both domain aliases. Never add their user
      // counts together: use the larger estimate rather than double counting.
      counts[article.id] = Math.max(counts[article.id] || 0, row.readers);
    }
  }
  return counts;
}

export function rankWeeklyIds(counts: Record<string, number>) {
  return Object.entries(counts)
    .filter(
      ([, readers]) =>
        Number.isSafeInteger(readers) && readers >= minimumWeeklyReaders
    )
    .sort(
      ([a, aReaders], [b, bReaders]) =>
        bReaders - aReaders || a.localeCompare(b)
    )
    .map(([id]) => id);
}
