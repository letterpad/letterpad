import { act, create } from "react-test-renderer";

import { storyDescription, storyImages } from "./cover-content";
import { StoryCover } from "./story-cover";

const photo = {
  photoId: "rice-photo",
  src: "https://images.unsplash.com/photo-rice",
  photographer: "Test Photographer",
  photographerUrl:
    "https://unsplash.com/@photographer?utm_source=letterpad&utm_medium=referral",
  photoUrl:
    "https://unsplash.com/photos/rice-photo?utm_source=letterpad&utm_medium=referral",
  query: "cooked rice",
  selectedAt: "2026-12-03T00:00:00Z",
  articleUrl: "https://writer.example/post/rice",
};

it("uses the subtitle, then excerpt, then a plain-text opening paragraph for descriptions", () => {
  expect(storyDescription(" A subtitle ", "An excerpt", "<p>Body</p>")).toBe(
    "A subtitle"
  );
  expect(
    storyDescription("   ", "An <b>excerpt</b> &amp; context", "<p>Body</p>")
  ).toBe("An excerpt & context");
  expect(
    storyDescription(
      "",
      "",
      "<h2>Heading</h2><p>A useful opening paragraph with enough detail to describe the actual article.</p><script>hidden</script>"
    )
  ).toBe(
    "A useful opening paragraph with enough detail to describe the actual article."
  );
});

it("uses the author cover before article images and skips invalid URLs, small images, and duplicates", () => {
  expect(
    storyImages(
      "/cover.jpg",
      `
    <img src="https://tracker.example/pixel" width="1" height="1">
    <img src="javascript:alert(1)">
    <img src="/cover.jpg">
    <img src="/article.jpg" width="1200" height="800">
    <img src="data:image/png;base64,abc">
    <img src="https://images.example/second.jpg">
    <img src="/fourth.jpg">
  `,
      "https://writer.example/"
    )
  ).toEqual([
    "https://writer.example/cover.jpg",
    "https://writer.example/article.jpg",
    "https://images.example/second.jpg",
  ]);
});

it("tries article images before the selected Unsplash photo and shows credit only for that photo", () => {
  const { root } = create(
    <StoryCover
      storyId="rice"
      title="Cooking jasmine rice"
      src="https://images.example/broken.jpg"
      images={["https://images.example/rice.jpg"]}
      photo={photo}
    />
  );
  expect(root.findAllByType("figcaption")).toHaveLength(0);
  act(() => root.findByType("img").props.onError());
  expect(root.findByType("img").props.src).toBe(
    "https://images.example/rice.jpg"
  );
  act(() => root.findByType("img").props.onError());
  expect(root.findByType("img").props.src).toBe(photo.src);
  expect(
    root
      .findByType("figcaption")
      .findAllByType("a")
      .map((link) => link.props.href)
  ).toEqual([photo.photographerUrl, photo.photoUrl]);
  act(() => root.findByType("img").props.onError());
  expect(root.findAllByType("img")).toHaveLength(0);
  expect(root.findAllByType("figure")).toHaveLength(0);
});

it("leaves new stories text-only until the daily service selects a photo", () => {
  const tree = create(<StoryCover storyId="new" title="A new story" />);
  expect(tree.toJSON()).toBeNull();
  expect(
    storyImages("javascript:alert(1)", "", "https://writer.example")
  ).toEqual([]);
});
