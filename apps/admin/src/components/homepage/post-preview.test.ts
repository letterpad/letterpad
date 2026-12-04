import { getPost } from "@/graphql/services/post/getPost";
import { getPostPreviewUrl } from "@/shared/postPreviewUrl";

jest.mock("react", () => ({ cache: (callback) => callback }));
jest.mock(
  "letterpad-graphql",
  () => ({ PostStatusOptions: { Published: "published" } }),
  { virtual: true }
);
jest.mock("@/graphql/resolvers/mapper", () => ({
  mapPostToGraphql: (post) => ({ ...post, __typename: "Post" }),
}));
jest.mock("@/graphql/utils/getMatchingFields", () => ({
  getMatchingFields: () => [],
}));

const findFirst = jest.fn();
function context(author = "writer") {
  return {
    prisma: { post: { findFirst } },
    client_author_id: author,
    dataloaders: {},
  } as never;
}
beforeEach(() => findFirst.mockReset());

it("loads the saved draft and scopes it to the current blog", async () => {
  findFirst.mockResolvedValue({
    id: "story",
    author_id: "writer",
    html: "Published body",
    html_draft: "Saved draft body",
  });
  const post = await getPost(
    { filters: { previewHash: "story" } },
    context(),
    {}
  );
  expect(findFirst).toHaveBeenCalledWith({
    where: { id: "story", author_id: "writer" },
  });
  expect(post).toMatchObject({ __typename: "Post", html: "Saved draft body" });
});

it("uses the existing body when no separate saved draft exists", async () => {
  findFirst.mockResolvedValue({
    id: "story",
    html: "Existing body",
    html_draft: null,
  });
  expect(
    await getPost({ filters: { previewHash: "story" } }, context(), {})
  ).toMatchObject({ html: "Existing body" });
});

it("preserves an intentionally empty draft", async () => {
  findFirst.mockResolvedValue({
    id: "story",
    html: "Published body",
    html_draft: "",
  });
  expect(
    await getPost({ filters: { previewHash: "story" } }, context(), {})
  ).toMatchObject({ html: "" });
});

it("does not return another blog's preview", async () => {
  const row = {
    id: "story",
    author_id: "other-writer",
    html_draft: "Private draft",
  };
  findFirst.mockImplementation(async ({ where }) =>
    Object.entries(where).every(([key, value]) => row[key] === value)
      ? row
      : null
  );
  expect(
    await getPost({ filters: { previewHash: "story" } }, context(), {})
  ).toMatchObject({ __typename: "NotFound" });
});

it.each([
  "https://writer.letterpad.app",
  "https://writer.letterpad.app/",
  "writer.letterpad.app",
  "https://writer.letterpad.app/blog?old=1",
])("builds a client preview URL from %s", (site) => {
  expect(getPostPreviewUrl(site, "story")).toBe(
    "https://writer.letterpad.app/preview/story"
  );
});

it.each([
  "",
  "javascript:alert(1)",
  "ftp://writer.example",
  "https://user:password@writer.example",
])("does not open a preview using an invalid site URL %s", (site) => {
  expect(getPostPreviewUrl(site, "story")).toBeNull();
});
