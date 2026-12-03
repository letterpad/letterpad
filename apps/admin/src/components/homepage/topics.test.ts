import tags from "@/graphql/resolvers/tag";

jest.mock("@/graphql/services/tag", () => ({}));
jest.mock("@/utils/slug", () => ({ createPathWithPrefix: jest.fn() }));
jest.mock(
  "letterpad-graphql",
  () => ({
    PostStatusOptions: { Published: "published" },
    PostTypes: { Post: "post" },
    TagType: { Tag: "Tag" },
    SortBy: { Desc: "Desc" },
    RegisterStep: {
      ProfileInfo: "ProfileInfo",
      SiteInfo: "SiteInfo",
      Registered: "Registered",
    },
  }),
  { virtual: true }
);

it("counts discoverable published posts and includes topics with one story", async () => {
  const findMany = jest.fn(async () => [
    { name: "_topic_photography", _count: { posts: 0 } },
    { name: "_topic_literature", _count: { posts: 1 } },
    { name: "_topic_travel-&-adventure", _count: { posts: 30 } },
    { name: "_topic_", _count: { posts: 5 } },
  ]);
  const resolve = tags.Query.popularTags;
  if (typeof resolve !== "function") throw new Error("Missing topic resolver");
  const result = await resolve(
    {},
    {},
    { prisma: { tag: { findMany } } } as never,
    {} as never
  );
  expect(result.rows?.map((row) => row.slug)).toEqual([
    "_topic_travel-&-adventure",
    "_topic_literature",
  ]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      select: expect.objectContaining({
        _count: {
          select: {
            posts: {
              where: expect.objectContaining({
                status: "published",
                type: "post",
                banned: false,
                exclude_from_home: false,
                slug: { not: "" },
                publishedAt: { lte: expect.any(Date) },
              }),
            },
          },
        },
      }),
    })
  );
});
