import { getHomepageCoverPhotos } from "@/lib/redis";

import { getPostCover } from "@/graphql/resolvers/utils/getPostCover";

jest.mock("@/lib/redis", () => ({ getHomepageCoverPhotos: jest.fn() }));
jest.mock("@/shared/getRootUrl", () => ({
  getRootUrl: () => "https://letterpad.example/",
}));

const photos = jest.mocked(getHomepageCoverPhotos);
const photo = {
  photoId: "one",
  src: "https://images.unsplash.com/photo-one",
  photographer: "A Photographer",
  photographerUrl: "https://unsplash.com/@photographer",
  photoUrl: "https://unsplash.com/photos/one",
  query: "laboratory",
  selectedAt: "2026-12-03T00:00:00Z",
  articleUrl: "https://writer.example/post/story",
};

beforeEach(() => photos.mockReset().mockResolvedValue({ story: photo }));

it("gives the public article theme the saved Unsplash cover and structured photographer credit", async () => {
  expect(
    await getPostCover({ id: "story", type: "post", cover_image: "" }, true)
  ).toEqual({
    src: photo.src,
    width: 0,
    height: 0,
    credit: {
      photographer: photo.photographer,
      photographerUrl: photo.photographerUrl,
      source: "Unsplash",
      sourceUrl: photo.photoUrl,
    },
  });
  expect(photos).toHaveBeenCalledWith(["story"]);
});

it("preserves authored covers and dimensions without attaching someone else's credit", async () => {
  expect(
    await getPostCover(
      {
        id: "story",
        type: "post",
        cover_image: "/own.jpg",
        cover_image_width: 1200,
        cover_image_height: 800,
      },
      true
    )
  ).toEqual({
    src: "https://letterpad.example/own.jpg",
    width: 1200,
    height: 800,
    credit: undefined,
  });
  expect(photos).not.toHaveBeenCalled();
});

it("does not inject selected public covers into the author's editor or unrelated pages", async () => {
  expect(
    (await getPostCover({ id: "story", type: "post", cover_image: "" }, false))
      .src
  ).toBe("");
  expect(
    (await getPostCover({ id: "story", type: "page", cover_image: "" }, true))
      .src
  ).toBe("");
  expect(photos).not.toHaveBeenCalled();
});

it("replaces legacy generated covers publicly and tolerates a cache outage", async () => {
  const post = {
    id: "story",
    type: "post",
    cover_image:
      "https://res.cloudinary.com/site/blog-images/ai-generated-homepage/old.jpg",
  };
  expect((await getPostCover(post, true)).src).toBe(photo.src);
  photos.mockRejectedValueOnce(new Error("unavailable"));
  expect((await getPostCover(post, true)).src).toBe("");
  expect((await getPostCover(post, false)).src).toBe(post.cover_image);
});
