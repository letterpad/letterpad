import {
  buildHomepageRecommendations,
  hasRecommendationQuality,
  RecommendationCandidate,
} from "./recommendations";

function story(id: string, overrides: Partial<RecommendationCandidate> = {}) {
  return {
    id,
    authorId: `author-${id}`,
    title: `A thoughtful story about ${id}`,
    description:
      "A useful summary with enough detail to help a reader decide whether to open this story.",
    readingTime: "3 min read",
    publishedAt: new Date("2026-11-27T12:00:00Z"),
    ...overrides,
  };
}

describe("buildHomepageRecommendations", () => {
  it("requires substance signals before a post can be called popular", () => {
    expect(hasRecommendationQuality(story("long-enough"))).toBe(true);
    expect(
      hasRecommendationQuality(
        story("thin", { readingTime: "1 min read", description: "Short." })
      )
    ).toBe(false);
    expect(
      hasRecommendationQuality(
        story("promo", { title: "Product review || best deals in minutes" })
      )
    ).toBe(false);
  });

  it("keeps qualified popular stories when fewer than three are available", () => {
    const recommendations = buildHomepageRecommendations(
      [{ story: story("popular-1"), views: 5 }],
      new Set(["lead", "latest-1"])
    );

    expect(recommendations.kind).toBe("popular");
    expect(recommendations.stories.map(({ id }) => id)).toEqual(["popular-1"]);
  });

  it("uses the topic link instead of reusing the latest feed or older stories", () => {
    expect(
      buildHomepageRecommendations(
        [
          { story: story("older-1"), views: 4 },
          { story: story("lead"), views: 8 },
          { story: story("latest-1"), views: 8 },
        ],
        new Set(["lead", "latest-1"])
      )
    ).toEqual({ kind: "empty", stories: [] });
  });

  it("deduplicates popular stories and excludes the lead and latest stories", () => {
    const pick = story("pick");
    const latest = story("latest");
    const popular = story("popular");
    const recommendations = buildHomepageRecommendations(
      [pick, latest, popular, popular, story("another")].map((story) => ({
        story,
        views: 8,
      })),
      new Set([pick.id, latest.id])
    );

    expect(recommendations.kind).toBe("popular");
    expect(recommendations.stories.map(({ id }) => id)).toEqual([
      "popular",
      "another",
    ]);
  });

  it("ranks eligible stories by engagement and date, with one story per author", () => {
    const strongest = story("strongest");
    const sameAuthor = story("same-author", { authorId: strongest.authorId });
    const newer = story("newer", { publishedAt: new Date("2026-11-28") });
    const older = story("older");
    const fourth = story("fourth");
    const result = buildHomepageRecommendations(
      [
        { story: older, views: 8 },
        { story: sameAuthor, views: 11 },
        { story: strongest, views: 12 },
        { story: fourth, views: 7 },
        { story: newer, views: 8 },
      ],
      new Set()
    );

    expect(result.stories.map(({ id }) => id)).toEqual([
      "strongest",
      "newer",
      "older",
    ]);
  });

  it("returns an explicit topic link state when there are no published stories", () => {
    expect(buildHomepageRecommendations([], new Set())).toEqual({
      kind: "empty",
      stories: [],
    });
  });
});
