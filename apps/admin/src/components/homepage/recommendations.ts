export type RecommendationCandidate = {
  id: string;
  authorId: string;
  title: string;
  description: string;
  readingTime: string;
  publishedAt: Date;
};

export type HomepageRecommendations<T extends RecommendationCandidate> = {
  kind: "popular" | "empty";
  stories: T[];
};

const recommendationSize = 3;
const minimumEngagedVisits = 5;

export function hasRecommendationQuality(story: RecommendationCandidate) {
  const title = story.title.trim();
  const description = story.description.trim();
  const readingMinutes = Number.parseInt(story.readingTime, 10);
  const looksPromotional =
    /\|\||\b(?:coupon code|discount code|buy now|limited-time offer|sign up today)\b/i.test(
      title
    );

  return (
    title.length >= 18 &&
    description.length >= 60 &&
    Number.isFinite(readingMinutes) &&
    readingMinutes >= 2 &&
    !looksPromotional
  );
}

export function buildHomepageRecommendations<T extends RecommendationCandidate>(
  popular: Array<{ story: T; views: number }>,
  visibleIds: ReadonlySet<string>
): HomepageRecommendations<T> {
  const byPost = new Map<string, { story: T; views: number }>();
  for (const { story, views } of popular) {
    if (
      views < minimumEngagedVisits ||
      visibleIds.has(story.id) ||
      !hasRecommendationQuality(story)
    ) {
      continue;
    }

    const previous = byPost.get(story.id);
    if (!previous || views > previous.views) {
      byPost.set(story.id, { story, views });
    }
  }

  const authors = new Set<string>();
  const stories = [...byPost.values()]
    .sort(
      (a, b) =>
        b.views - a.views ||
        b.story.publishedAt.getTime() - a.story.publishedAt.getTime()
    )
    .filter(({ story }) => {
      if (authors.has(story.authorId)) return false;
      authors.add(story.authorId);
      return true;
    })
    .slice(0, recommendationSize)
    .map(({ story }) => story);

  return { kind: stories.length ? "popular" : "empty", stories };
}
