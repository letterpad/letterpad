import { rankWeeklyIds, sumWeeklyViews, weeklyViewDates } from "./weekly-views";

it("uses exactly seven date buckets including today across year boundaries", () => {
  expect(weeklyViewDates(new Date("2027-01-03T08:00:00Z"))).toEqual([
    "2027-01-03",
    "2027-01-02",
    "2027-01-01",
    "2026-12-31",
    "2026-12-30",
    "2026-12-29",
    "2026-12-28",
  ]);
});

it("sums only real positive view counts and gives ties a stable order", () => {
  const counts = sumWeeklyViews([
    { first: 3, second: 2, invalid: -1 },
    null,
    { first: 2, third: 2, broken: Number.NaN },
  ]);
  expect(counts).toEqual({ first: 5, second: 2, third: 2 });
  expect(rankWeeklyIds(counts)).toEqual(["first", "second", "third"]);
});
