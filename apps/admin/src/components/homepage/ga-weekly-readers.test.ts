import { BetaAnalyticsDataClient } from "@google-analytics/data";

import { prisma } from "@/lib/prisma";

import {
  fetchWeeklyArticleReaders,
  weeklyReadersReport,
} from "./ga-weekly-readers";

jest.mock("next/cache", () => ({ unstable_cache: (callback) => callback }));
jest.mock("@/shared/getRootUrl", () => ({
  getRootUrl: () => "https://letterpad.app",
}));
jest.mock("@/lib/prisma", () => ({
  prisma: { post: { findMany: jest.fn() } },
}));
jest.mock("@google-analytics/data", () => ({
  BetaAnalyticsDataClient: jest.fn(),
}));

const report = jest.fn();
const close = jest.fn(async () => {});
const originalEmail = process.env.GA_CLIENT_EMAIL;
const originalKey = process.env.GA_PRIVATE_KEY;
beforeEach(() => {
  process.env.GA_CLIENT_EMAIL = "test@example.invalid";
  process.env.GA_PRIVATE_KEY = "test-only-key";
  jest
    .mocked(BetaAnalyticsDataClient)
    .mockImplementation(() => ({ runReport: report, close }) as never);
  report.mockReset();
  close.mockClear();
  jest.mocked(prisma.post.findMany).mockReset();
});
afterEach(() => {
  if (originalEmail === undefined) delete process.env.GA_CLIENT_EMAIL;
  else process.env.GA_CLIENT_EMAIL = originalEmail;
  if (originalKey === undefined) delete process.env.GA_PRIVATE_KEY;
  else process.env.GA_PRIVATE_KEY = originalKey;
});

it("queries unique active users over the entire seven-day window, not raw views or daily sums", () => {
  const request = weeklyReadersReport("429749220");
  expect(request.dateRanges).toEqual([
    { startDate: "6daysAgo", endDate: "today" },
  ]);
  expect(request.dimensions).toEqual([
    { name: "hostName" },
    { name: "pagePath" },
  ]);
  expect(request.metrics).toEqual([{ name: "activeUsers" }]);
  expect(request.property).toBe("properties/429749220");
});

it("maps the report to actual article IDs and closes the API client", async () => {
  report.mockResolvedValue([
    {
      rows: [
        {
          dimensionValues: [
            { value: "writer.letterpad.app" },
            { value: "/post/story" },
          ],
          metricValues: [{ value: "9" }],
        },
      ],
    },
  ]);
  jest.mocked(prisma.post.findMany).mockResolvedValue([
    {
      id: "post-id",
      slug: "story",
      author: { username: "writer", domain: null },
    },
  ] as never);
  expect(await fetchWeeklyArticleReaders("429749220", "letterpad.app")).toEqual(
    { "post-id": 9 }
  );
  expect(report).toHaveBeenCalledWith(weeklyReadersReport("429749220"), {
    timeout: 10000,
  });
  expect(close).toHaveBeenCalledTimes(1);
});

it("propagates GA failures so the job can preserve its last saved ranking", async () => {
  report.mockRejectedValue(new Error("unavailable"));
  await expect(
    fetchWeeklyArticleReaders("429749220", "letterpad.app")
  ).rejects.toThrow("unavailable");
  expect(prisma.post.findMany).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledTimes(1);
});
