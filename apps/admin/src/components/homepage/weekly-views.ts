export function weeklyViewDates(now = new Date()) {
  return Array.from({ length: 7 }, (_, index) =>
    new Date(now.getTime() - index * 86_400_000).toISOString().slice(0, 10)
  );
}

export function sumWeeklyViews(days: Array<Record<string, number> | null>) {
  const counts: Record<string, number> = {};
  for (const day of days) {
    for (const [id, value] of Object.entries(day || {})) {
      const count = Number(value);
      if (
        !/^[\w-]{1,100}$/.test(id) ||
        !Number.isSafeInteger(count) ||
        count <= 0
      )
        continue;
      counts[id] = (counts[id] || 0) + count;
    }
  }
  return counts;
}

export function rankWeeklyIds(counts: Record<string, number>) {
  return Object.entries(counts)
    .filter(([, views]) => Number.isSafeInteger(views) && views > 0)
    .sort(([a, aViews], [b, bViews]) => bViews - aViews || a.localeCompare(b))
    .map(([id]) => id);
}
