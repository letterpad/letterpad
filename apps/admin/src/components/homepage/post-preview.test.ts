import { getPost } from "@/graphql/services/post/getPost";
import { signPostPreview } from "@/lib/post-preview";
import { getPostPreviewUrl } from "@/shared/postPreviewUrl";

jest.mock("react", () => ({ cache: (callback) => callback }));
jest.mock(
  "letterpad-graphql",
  () => ({ PostStatusOptions: { Published: "published", Trashed: "trashed" } }),
  { virtual: true }
);
jest.mock("@/lib/publications", () => ({
  editablePostWhere: ({ id, role }, authorId) => ({
    publication_id: id,
    ...(role === "writer" ? { author_id: authorId, type: "post" } : {}),
  }),
  getPublicationAccess: jest.fn(async (_, authorId, publicationId) =>
    authorId === "writer" ? { role: "writer", id: publicationId } : null
  ),
}));
jest.mock("@/graphql/resolvers/mapper", () => ({
  mapPostToGraphql: (post) => ({ ...post, __typename: "Post" }),
}));

const findFirst = jest.fn();
function context(publicationId = "publication") {
  return {
    prisma: { post: { findFirst } },
    publication: { id: publicationId, owner_id: "owner" },
  } as never;
}

const secret = process.env.SECRET_KEY;
beforeEach(() => {
  findFirst.mockReset();
  process.env.SECRET_KEY = "preview-test-secret";
});
afterEach(() => {
  if (secret === undefined) delete process.env.SECRET_KEY;
  else process.env.SECRET_KEY = secret;
});

const preview = (issuedBy = "writer") =>
  signPostPreview({ postId: "story", publicationId: "publication", issuedBy });

it("loads the saved draft and scopes it to its publication and writer", async () => {
  findFirst.mockResolvedValue({
    id: "story",
    author_id: "writer",
    html: "Published body",
    html_draft: "Saved draft body",
  });
  const post = await getPost(
    { filters: { previewHash: preview() } },
    context()
  );
  expect(findFirst).toHaveBeenCalledWith({
    where: {
      AND: [
        { publication_id: "publication", author_id: "writer", type: "post" },
        {},
      ],
      id: "story",
      status: { not: "trashed" },
    },
  });
  expect(post).toMatchObject({ __typename: "Post", html: "Saved draft body" });
});

it.each([
  [null, "Existing body"],
  ["", ""],
])("uses a saved draft when present (%s)", async (draft, expected) => {
  findFirst.mockResolvedValue({
    id: "story",
    html: "Existing body",
    html_draft: draft,
  });
  expect(
    await getPost({ filters: { previewHash: preview() } }, context())
  ).toMatchObject({ html: expected });
});

it("rejects bare IDs, other publications, tampered signatures, and removed writers", async () => {
  const valid = preview();
  for (const [hash, publicationId] of [
    ["story", "publication"],
    [valid, "other-publication"],
    [valid.slice(0, -2) + "A" + valid.slice(-1), "publication"],
    [preview("removed"), "publication"],
  ]) {
    expect(
      await getPost({ filters: { previewHash: hash } }, context(publicationId))
    ).toMatchObject({ __typename: "NotFound" });
  }
  expect(findFirst).not.toHaveBeenCalled();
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
