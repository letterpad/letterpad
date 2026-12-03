import { act, create } from "react-test-renderer";

import { storyImages } from "./cover-content";
import { coverTopic } from "./cover-topic";
import { StoryCover } from "./story-cover";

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

it("tries an article image after a broken cover, then keeps story artwork if all images fail", () => {
  const { root } = create(
    <StoryCover
      storyId="rice"
      title="Cooking jasmine rice"
      src="https://images.example/broken.jpg"
      images={["https://images.example/rice.jpg"]}
    />
  );
  act(() => root.findByType("img").props.onError());
  expect(root.findByType("img").props.src).toBe(
    "https://images.example/rice.jpg"
  );
  act(() => root.findByType("img").props.onError());
  expect(root.findAllByType("img")).toHaveLength(0);
  expect(root.findByProps({ "data-cover-topic": "food" })).toBeDefined();
});

it.each([
  ["Keeping Up With Dota 2 Patches Without Losing the Plot", "game"],
  ["GitHub corrected Code Quality settings", "code"],
  ["Rinsing and soaking jasmine rice", "food"],
  ["A quiet afternoon", "writing"],
])("matches the illustration to %s", (title, art) => {
  expect(coverTopic(title).art).toBe(art);
});

it("prefers title context over the excerpt and does not match partial words", () => {
  expect(coverTopic("Photography on the coast", "AI tools and code").art).toBe(
    "camera"
  );
  expect(coverTopic("A chair in Spain").art).toBe("writing");
  expect(
    storyImages("javascript:alert(1)", "", "https://writer.example")
  ).toEqual([]);
});
