import { prisma } from "@/lib/prisma";

import { GET } from "@/app/(protected)/api/cron/1h/trending/route";

import { fetchWeeklyArticleReaders } from "./ga-weekly-readers";
import { refreshWeeklyArticleReaders } from "./refresh-weekly-readers";
import { getWeeklyArticleReaders } from "./stored-weekly-readers";

jest.mock("@/lib/prisma", () => ({
  prisma: { trending: { findMany: jest.fn() }, $transaction: jest.fn() },
}));
jest.mock("./ga-weekly-readers", () => ({
  fetchWeeklyArticleReaders: jest.fn(),
}));
jest.mock("@/shared/getRootUrl", () => ({
  getRootUrl: () => "https://letterpad.app",
}));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it("serves saved scores without querying GA and rejects stale snapshots", async () => {
  jest.mocked(prisma.trending.findMany).mockResolvedValue([
    { post_id: "one", views: 7 },
    { post_id: "two", views: 5 },
  ] as never);
  expect(await getWeeklyArticleReaders()).toEqual({ one: 7, two: 5 });
  expect(prisma.trending.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { updatedAt: { gte: expect.any(Date) }, views: { gte: 5 } },
    })
  );
  expect(fetchWeeklyArticleReaders).not.toHaveBeenCalled();
});

it("atomically replaces the stored ranking after a successful report", async () => {
  jest
    .mocked(fetchWeeklyArticleReaders)
    .mockResolvedValue({ two: 5, one: 7, small: 1 });
  const transaction = {
    trending: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  jest
    .mocked(prisma.$transaction)
    .mockImplementation(async (callback) => callback(transaction) as never);
  expect(await refreshWeeklyArticleReaders()).toEqual({ stories: 2 });
  expect(transaction.trending.deleteMany).toHaveBeenCalledWith({});
  expect(transaction.trending.createMany).toHaveBeenCalledWith({
    data: [
      { post_id: "one", views: 7 },
      { post_id: "two", views: 5 },
    ],
  });
});

it("leaves the previous snapshot untouched when GA fails", async () => {
  jest
    .mocked(fetchWeeklyArticleReaders)
    .mockRejectedValue(new Error("unavailable"));
  await expect(refreshWeeklyArticleReaders()).rejects.toThrow("unavailable");
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("clears an obsolete ranking after a successful empty report", async () => {
  jest.mocked(fetchWeeklyArticleReaders).mockResolvedValue({});
  const transaction = {
    trending: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  jest
    .mocked(prisma.$transaction)
    .mockImplementation(async (callback) => callback(transaction) as never);
  expect(await refreshWeeklyArticleReaders()).toEqual({ stories: 0 });
  expect(transaction.trending.deleteMany).toHaveBeenCalled();
  expect(transaction.trending.createMany).not.toHaveBeenCalled();
});

it("rejects unauthenticated job triggers without querying GA or writing", async () => {
  const original = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "test-job-secret";
  try {
    expect(
      (await GET(new Request("https://letterpad.app/api/cron/1h/trending")))
        .status
    ).toBe(401);
    expect(fetchWeeklyArticleReaders).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  } finally {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  }
});
