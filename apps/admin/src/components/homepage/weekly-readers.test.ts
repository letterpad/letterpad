import {
  articleReadersFromReport,
  matchArticleReaders,
  rankWeeklyIds,
} from "./weekly-readers";

function reportRow(host: string, path: string, users: string) {
  return {
    dimensionValues: [{ value: host }, { value: path }],
    metricValues: [{ value: users }],
  };
}

it("only accepts article pages with at least five active users", () => {
  expect(
    articleReadersFromReport([
      reportRow("writer.letterpad.app", "/post/a%20story/", "5"),
      reportRow("writer.letterpad.app", "/post/refresh-spam", "1"),
      reportRow("writer.letterpad.app", "/post/too-small", "4"),
      reportRow("writer.letterpad.app", "/", "1000"),
      reportRow("writer.letterpad.app", "/post/%zz", "6"),
      reportRow("writer.letterpad.app", "/post/broken", "NaN"),
    ])
  ).toEqual([{ host: "writer.letterpad.app", slug: "a story", readers: 5 }]);
});

it("matches both article slug and verified writer domain without adding users across aliases", () => {
  const rows = articleReadersFromReport([
    reportRow("writer.letterpad.app", "/post/shared-slug", "8"),
    reportRow("www.writer.example", "/post/shared-slug", "7"),
    reportRow("unverified.example", "/post/shared-slug", "1000"),
    reportRow("writer.letterpad.app.evil.example", "/post/shared-slug", "1000"),
  ]);
  expect(
    matchArticleReaders(
      rows,
      [
        {
          id: "correct",
          slug: "shared-slug",
          author: {
            username: "writer",
            domain: { name: "writer.example", mapped: true },
          },
        },
        {
          id: "other-author",
          slug: "shared-slug",
          author: {
            username: "other",
            domain: { name: "unverified.example", mapped: false },
          },
        },
      ],
      "letterpad.app"
    )
  ).toEqual({ correct: 8 });
});

it("ranks active users with a minimum audience and deterministic ties", () => {
  expect(
    rankWeeklyIds({
      first: 20,
      beta: 5,
      alpha: 5,
      self: 1,
      missing: Number.NaN,
      fractional: 6.5,
    })
  ).toEqual(["first", "alpha", "beta"]);
});
