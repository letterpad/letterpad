import { act, create, ReactTestInstance } from "react-test-renderer";

import { prisma } from "@/lib/prisma";

import Header from "@/components/header/Header";
import {
  getLetterpadCategories,
  getLetterpadPosts,
} from "@/components/website_v2/data";
import Footer from "@/components/website_v2/Footer";

import TopicPage, {
  generateMetadata as topicMetadata,
} from "@/app/(public)/tag/[name]/page";
import TopicsPage from "@/app/(public)/topics/page";

import { Homepage } from "./index";
import { getWeeklyArticleReaders } from "./stored-weekly-readers";
import { EditorialTopicStory, StoryMeta, TopicStoryRow } from "./story";
import { decodeTopicSlug } from "./topics";

jest.mock("next/font/local", () => () => ({ variable: "test-font" }));
jest.mock("next/dist/client/use-intersection", () => ({
  useIntersection: () => [() => {}, false, () => {}],
}));
jest.mock("next-auth", () => ({ getServerSession: async () => null }));
jest.mock("next-auth/react", () => ({ useSession: () => ({ data: null }) }));
jest.mock(
  "ui/dist/index.mjs",
  () => ({
    useTheme: () => ({ theme: "light" }),
    AuthModal: () => null,
    Button: "button",
    Drawer: ({ children }) => children,
    ThemeSwitcher: () => null,
  }),
  { virtual: true }
);
jest.mock("@/pages/api/auth/[...nextauth]", () => ({ options: () => ({}) }));
jest.mock("@/components/website_v2/adminActions", () => ({
  AdminActions: () => null,
}));
jest.mock("@/components/profile-dd", () => ({ ProfileDropdown: () => null }));
jest.mock("@/components/website_v2/data", () => ({
  doOmniSearch: jest.requireActual("./data").searchHomepageStories,
  getLetterpadPosts: jest.fn(),
  getLetterpadCategories: jest.fn(),
}));
jest.mock("@/components/website_v2/infinite-list", () => ({
  InfiniteList: () => null,
}));
jest.mock("ui/dist/isomorphic.mjs", () => ({ Image: () => null }), {
  virtual: true,
});
jest.mock("/public/logo/logo-full.png", () => ({ src: "test-logo" }), {
  virtual: true,
});
jest.mock("@/track", () => ({
  track: jest.fn(),
  EventAction: { Click: "click" },
  EventCategory: { Topic: "topic" },
}));
jest.mock("@/app/ads", () => ({ Ads: () => null }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    post: { findMany: jest.fn(), findFirst: jest.fn() },
    trending: { findMany: jest.fn() },
  },
}));
jest.mock("@/lib/redis", () => ({
  getHomepageReviews: async () => null,
  getHomepageCoverPhotos: async () => null,
}));
jest.mock("@/shared/getRootUrl", () => ({
  getRootUrl: () => "https://letterpad.example/",
}));
jest.mock("@/utils/utils", () => ({ isPostgresDb: () => false }));
jest.mock(
  "letterpad-graphql",
  () => ({
    PostStatusOptions: { Published: "Published" },
    PostTypes: { Post: "Post" },
    SortBy: { Desc: "Desc" },
    RegisterStep: {
      ProfileInfo: "ProfileInfo",
      SiteInfo: "SiteInfo",
      Registered: "Registered",
    },
  }),
  { virtual: true }
);
jest.mock("./homepage.css", () => ({}));

jest.mock("./stored-weekly-readers", () => ({
  getWeeklyArticleReaders: jest.fn(async () => ({})),
}));

const stories = jest.mocked(prisma.post.findMany);
const findPick = jest.mocked(prisma.post.findFirst);
const trending = jest.mocked(prisma.trending.findMany);
const originalNewsroomUrl = process.env.NEWSROOM_HOMEPAGE_URL;
const coverUrl = "https://images.example/story-cover.jpg";
const avatarUrl = "https://images.example/author-avatar.jpg";

it.each(["_topic_travel-%26-adventure", "_topic_travel-&-adventure"])(
  "loads travel stories and selects a single topic for %s",
  async (name) => {
    jest.mocked(getLetterpadPosts).mockResolvedValueOnce({
      letterpadLatestPosts: { __typename: "PostsNode", rows: [], count: 0 },
    } as never);
    const { root } = create(await TopicPage({ params: { name } }));
    expect(getLetterpadPosts).toHaveBeenLastCalledWith({
      filters: { tag: "_topic_travel-&-adventure" },
    });
    expect(root.findByType("h1").children.join("")).toBe("Travel");
    const selected = root
      .findByProps({ "aria-label": "Story topics" })
      .findAllByType("a")
      .filter(({ props }) => props["aria-current"] === "page");
    expect(selected).toHaveLength(1);
    expect(selected[0].props.href).toBe("/tag/_topic_travel-%26-adventure");
    expect(topicMetadata({ params: { name } }).title).toBe(
      "Travel | Letterpad"
    );
  }
);

it("keeps malformed escapes usable and decodes topic slugs only once", () => {
  expect(decodeTopicSlug("_topic_100%")).toBe("_topic_100%");
  expect(decodeTopicSlug("_topic_%2526")).toBe("_topic_%26");
});

function row(id: string, reading_time = "4", cover_image = "") {
  return {
    id,
    title: `A thoughtful story about ${id}`,
    slug: id,
    reading_time,
    cover_image,
    sub_title: "",
    excerpt:
      "A useful summary with enough detail to help a reader decide whether to open this story.",
    publishedAt: new Date("2026-11-20T12:00:00Z"),
    author: {
      id: `author-${id}`,
      name: "Test Writer",
      username: id,
      avatar: avatarUrl,
      favourite: false,
      setting: { site_url: `https://${id}.example/` },
    },
  };
}

function topicPost(
  id: string,
  cover: string,
  readingTime = "3 mins"
): TopicStoryRow {
  const { title, author } = row(id);
  return {
    __typename: "Post",
    id,
    title,
    slug: `/post/${id}`,
    createdAt: "2026-11-20T12:00:00Z",
    featured: false,
    cover_image: { src: cover, width: 800, height: 400 },
    author: {
      ...author,
      __typename: "Author",
      site_url: author.setting.site_url,
    },
    stats: { reading_time: readingTime },
  };
}

function storyLinks(root: ReactTestInstance) {
  return root
    .findAllByType("a")
    .filter(({ props }) => /\.example\/post\//.test(props.href));
}

beforeEach(() => {
  jest
    .mocked(getLetterpadCategories)
    .mockReset()
    .mockResolvedValue({
      popularTags: {
        rows: [
          { slug: "/tag/_topic_technology", count: 10 },
          { slug: "/tag/_topic_travel-&-adventure", count: 30 },
          { slug: "/tag/_topic_photography", count: 0 },
          { slug: "/tag/_topic_literature", count: 1 },
          { slug: "/tag/_topic_", count: 5 },
        ],
      },
    } as never);
  delete process.env.NEWSROOM_HOMEPAGE_URL;
  stories.mockReset().mockResolvedValue([]);
  jest.mocked(getWeeklyArticleReaders).mockReset().mockResolvedValue({});
  findPick.mockReset().mockResolvedValue(null);
  trending.mockReset().mockResolvedValue([]);
});

it("omits empty topics from the homepage navigation and topic directory", async () => {
  const home = create(await Homepage({})).root;
  const nav = home.findByProps({ "aria-label": "Story topics" });
  const links = nav.findAllByType("a").map(({ props }) => props.href);
  expect(links).toContain("/tag/_topic_technology");
  expect(links).toContain("/tag/_topic_literature");
  expect(links).not.toContain("/tag/_topic_photography");
  const directory = create(await TopicsPage()).root.findByProps({
    "aria-label": "All topics",
  });
  const directoryLinks = directory
    .findAllByType("a")
    .map(({ props }) => props.href);
  expect(directoryLinks).toHaveLength(3);
  expect(directoryLinks).not.toContain("/tag/_topic_photography");
  expect(directoryLinks).not.toContain("/tag/_topic_");
});

afterEach(() => {
  if (originalNewsroomUrl === undefined)
    delete process.env.NEWSROOM_HOMEPAGE_URL;
  else process.env.NEWSROOM_HOMEPAGE_URL = originalNewsroomUrl;
  jest.restoreAllMocks();
});

it("renders an author's cover and leaves a coverless topic card text-only", () => {
  const { root } = create(
    <>
      <EditorialTopicStory post={topicPost("covered", coverUrl)} />
      <EditorialTopicStory post={topicPost("coverless", "")} />
    </>
  );
  const [covered, coverless] = root.findAllByType("article");
  const image = covered.findByType("img");
  expect(image.props).toMatchObject({
    src: coverUrl,
    alt: "",
    loading: "lazy",
  });
  expect(covered.findByProps({ "data-story-cover": "" })).toBeDefined();
  expect(coverless.findAllByProps({ "data-story-cover": "" })).toHaveLength(0);
});

it("does not manufacture placeholder artwork or use an author's avatar as a cover", () => {
  const post = topicPost("coverless", "");
  const first = create(<EditorialTopicStory post={post} />);
  const second = create(<EditorialTopicStory post={post} />);
  const artwork = { "data-story-cover-art": "" };
  expect(first.root.findAllByProps(artwork)).toHaveLength(0);
  expect(second.root.findAllByProps(artwork)).toHaveLength(0);
  expect(JSON.stringify(first.toJSON())).not.toContain('"Letterpad"');
  expect(first.root.findAllByType("img")).toHaveLength(0);
  expect(JSON.stringify(first.toJSON())).not.toContain(avatarUrl);
});

it("removes a broken cover without inventing artwork, and retries a changed URL", () => {
  const { root, update } = create(
    <EditorialTopicStory post={topicPost("broken", coverUrl)} />
  );
  const image = root.findByType("img");
  act(() => image.props.onError?.());
  expect(root.findAllByType("img")).toHaveLength(0);
  expect(root.findAllByProps({ "data-story-cover": "" })).toHaveLength(0);
  expect(root.findAllByProps({ "data-story-cover-art": "" })).toHaveLength(0);

  const nextUrl = "https://images.example/replacement.jpg";
  act(() =>
    update(<EditorialTopicStory post={topicPost("broken", nextUrl)} />)
  );
  expect(root.findByType("img").props.src).toBe(nextUrl);
});

it("renders the actual lead cover without repeated placeholder artwork on latest and popular cards", async () => {
  stories.mockResolvedValueOnce([
    row("lead", "4", coverUrl),
    row("latest"),
  ] as never);
  trending.mockResolvedValueOnce([
    { post: row("popular"), views: 12 },
  ] as never);

  const { root } = create(await Homepage({}));
  const lead = root.findByProps({ className: "editorial-weekly-grid" });
  expect(lead.findByType("img").props).toMatchObject({
    src: coverUrl,
    loading: "eager",
  });
  expect(
    root
      .findByProps({ className: "editorial-latest" })
      .findAllByProps({ "data-story-cover-art": "" })
  ).toHaveLength(0);
  expect(
    root
      .findByProps({ className: "editorial-discovery" })
      .findAllByProps({ "data-story-cover-art": "" })
  ).toHaveLength(0);
});

it("ranks six eligible stories by seven-day active readers and shows each story once across sections", async () => {
  const top = Array.from({ length: 6 }, (_, index) => row(`top-${index}`));
  const latest = row("latest");
  jest.mocked(getWeeklyArticleReaders).mockResolvedValue({
    hidden: 10000,
    ...Object.fromEntries(top.map((story, index) => [story.id, 100 - index])),
  });
  stories
    .mockResolvedValueOnce(top.map(({ id }) => ({ id })) as never)
    .mockResolvedValueOnce([top[0], latest] as never)
    .mockResolvedValueOnce([...top].reverse() as never);
  const { root } = create(await Homepage({}));
  expect(root.findByProps({ id: "weekly-stories" }).children).toEqual([
    "Most viewed this week",
  ]);
  const grid = root.findByProps({ className: "editorial-weekly-grid" });
  expect(grid.findAllByType("article")).toHaveLength(6);
  expect(storyLinks(grid).map(({ props }) => props.href)).toEqual(
    top.map((story) => `https://${story.id}.example/post/${story.id}`)
  );
  expect(storyLinks(root).map(({ props }) => props.href)).toEqual([
    ...top.map((story) => `https://${story.id}.example/post/${story.id}`),
    "https://latest.example/post/latest",
  ]);
  expect(stories).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      where: expect.objectContaining({ AND: expect.any(Array) }),
      select: { id: true },
    })
  );
});

it("offers topics instead of repeating fresh stories when there are no eligible popular stories", async () => {
  stories.mockResolvedValueOnce([row("first"), row("second")] as never);

  const { root } = create(await Homepage({}));
  expect(root.findByProps({ id: "weekly-stories" }).children).toEqual([
    "Discover stories",
  ]);
  const discovery = root.findByProps({ className: "editorial-discovery" });
  expect(discovery.findByType("h2").children).toEqual(["Explore a topic"]);
  expect(discovery.findByType("a").props.href).toBe("/topics");
  expect(storyLinks(root)).toHaveLength(2);
  expect(stories).toHaveBeenCalledTimes(1);
});

it("keeps refresh-only traffic out of the popular grid", async () => {
  jest.mocked(getWeeklyArticleReaders).mockResolvedValue({ self: 1 });
  const fresh = Array.from({ length: 6 }, (_, index) => row(`fresh-${index}`));
  stories.mockResolvedValueOnce(fresh as never);
  const { root } = create(await Homepage({}));
  expect(root.findByProps({ id: "weekly-stories" }).children).toEqual([
    "Discover stories",
  ]);
  expect(stories).toHaveBeenCalledTimes(1);
});

it("uses recent stories until six stories have a sufficient audience", async () => {
  jest.mocked(getWeeklyArticleReaders).mockResolvedValue({ popular: 100 });
  const fresh = Array.from({ length: 6 }, (_, index) => row(`fresh-${index}`));
  stories
    .mockResolvedValueOnce([{ id: "popular" }] as never)
    .mockResolvedValueOnce(fresh as never)
    .mockResolvedValueOnce([row("popular")] as never);
  const { root } = create(await Homepage({}));
  expect(root.findByProps({ id: "weekly-stories" }).children).toEqual([
    "Discover stories",
  ]);
  const grid = root.findByProps({ className: "editorial-weekly-grid" });
  expect(storyLinks(grid).map(({ props }) => props.href)).toEqual(
    fresh.map((story) => `https://${story.id}.example/post/${story.id}`)
  );
});

it("renders canonical reading time for numeric and legacy minute values and omits invalid values", async () => {
  stories.mockResolvedValueOnce([
    row("current", "5"),
    row("legacy", "1 mins"),
    row("label", " 8 MINS READ "),
    row("blank", ""),
    row("zero", "0"),
    row("invalid", "unknown"),
  ] as never);
  const { root } = create(await Homepage({}));
  const times = root.findAllByType("article").map((article) =>
    article
      .findByProps({ className: "editorial-meta" })
      .findAllByType("span")
      .map(({ children }) => children.join(""))
      .filter((text) => text !== "·")
  );
  expect(times).toEqual([
    ["5 min read"],
    ["1 min read"],
    ["8 min read"],
    [],
    [],
    [],
  ]);
});

it("shows descriptions and the published date on lead, latest, and recommended stories", async () => {
  stories.mockResolvedValueOnce([
    row("lead"),
    row("popular"),
    {
      ...row("latest"),
      sub_title: "   ",
      excerpt: "",
      html: "<p>A clear opening paragraph that fills in for a missing saved description.</p>",
    },
  ] as never);
  trending.mockResolvedValueOnce([
    { post: row("popular"), views: 12 },
  ] as never);
  const { root } = create(await Homepage({}));
  const times = root.findAllByType("time");
  expect(times).toHaveLength(3);
  expect(times.map((time) => time.props.dateTime)).toEqual(
    Array(3).fill("2026-11-20T12:00:00.000Z")
  );
  expect(times.map((time) => time.children.join(""))).toEqual(
    Array(3).fill("20 Nov 2026")
  );
  expect(root.findAllByProps({ className: "editorial-excerpt" })).toHaveLength(
    3
  );
  expect(
    root
      .findByProps({ className: "editorial-weekly-grid" })
      .findAllByProps({ className: "editorial-excerpt" })
      .at(-1)?.children
  ).toEqual([
    "A clear opening paragraph that fills in for a missing saved description.",
  ]);
});

it("omits invalid publication dates instead of displaying a creation date or Invalid Date", () => {
  const { root } = create(
    <StoryMeta
      story={{
        id: "unknown-date",
        title: "A story",
        url: "https://writer.example/post/story",
        author: "Writer",
        authorId: "writer",
        authorHref: "/@writer",
        readingTime: "3 min read",
        publishedAt: "not-a-date",
      }}
    />
  );
  expect(root.findAllByType("time")).toHaveLength(0);
});

it("preserves cursor pagination without a lead or recommendations on older pages", async () => {
  stories.mockResolvedValueOnce(
    Array.from({ length: 11 }, (_, index) => row(`older-${index}`)) as never
  );

  const { root } = create(await Homepage({ cursor: "previous" }));
  expect(stories).toHaveBeenCalledWith(
    expect.objectContaining({ cursor: { id: "previous" }, skip: 1, take: 11 })
  );
  expect(root.findAllByType("aside")).toHaveLength(0);
  expect(storyLinks(root)).toHaveLength(10);
  expect(root.findAllByType("a").map(({ props }) => props.href)).toEqual(
    expect.arrayContaining([
      "/?before=older-9#latest-stories",
      "/#latest-stories",
    ])
  );
});

it("links to the About page from the primary navigation and footer", async () => {
  const { root } = create(await Homepage({}));
  const nav = root.findByProps({ "aria-label": "Primary navigation" });
  const footer = root.findByType("footer");
  for (const landmark of [nav, footer]) {
    const about = landmark
      .findAllByType("a")
      .find(({ props }) => props.href === "/about");
    expect(about?.children).toEqual(["About"]);
    expect(about?.props["aria-current"]).toBeUndefined();
  }
});

it("renders an About page with a main landmark, active navigation, and reader and writer links", async () => {
  // Resolve the route at runtime so a missing page fails this test alone.
  const { default: AboutPage, metadata } = await import(
    "@/app/(public)/about/" + "page"
  );
  const { root } = create(await AboutPage());
  const main = root.findByType("main");
  expect(main.findByType("h1").children).toEqual(["About Letterpad"]);
  expect(metadata.title).toBe("About | Letterpad");
  const copy = main
    .findAllByType("p")
    .map(({ children }) => children.join(""))
    .join(" ");
  expect(copy).toMatch(/independent writers/i);
  expect(copy).toMatch(/community/i);
  expect(main.findAllByType("a").map(({ props }) => props.href)).toEqual(
    expect.arrayContaining(["/", "/register"])
  );
  const nav = root.findByProps({ "aria-label": "Primary navigation" });
  const current = nav
    .findAllByType("a")
    .filter(({ props }) => props["aria-current"] === "page");
  expect(current.map(({ props }) => props.href)).toEqual(["/about"]);
});

it("links to About from the public site menu and footer", () => {
  const { root } = create(
    <>
      <Header />
      <Footer />
    </>
  );
  expect(
    root
      .findByType("nav")
      .findAllByType("a")
      .some(({ props }) => props.href === "/about")
  ).toBe(true);
  expect(
    root
      .findByType("footer")
      .findAllByType("a")
      .some(({ props }) => props.href === "/about")
  ).toBe(true);
});

it("recovers when the browser reports an image failure before hydration", () => {
  const post = topicPost("early-failure", coverUrl);
  let rendered: ReturnType<typeof create>;
  act(() => {
    rendered = create(<EditorialTopicStory post={post} />, {
      createNodeMock: ({ type }) =>
        type === "img" ? { complete: true, naturalWidth: 0 } : null,
    });
  });
  expect(rendered!.root.findAllByType("img")).toHaveLength(0);
  expect(
    rendered!.root.findAllByProps({ "data-story-cover-art": "" })
  ).toHaveLength(0);
});

it("keeps the topic navigation and searches the published feed", async () => {
  const showModal = jest.fn();
  const focus = jest.fn();
  const { root } = create(await Homepage({}), {
    createNodeMock: ({ type }) => {
      if (type === "dialog") return { showModal };
      if (type === "input") return { value: "  thoughtful  ", focus };
      return null;
    },
  });

  const topics = root.findByProps({ "aria-label": "Story topics" });
  expect(topics.findAllByType("a").map(({ props }) => props.href)).toContain(
    "/tag/_topic_technology"
  );

  const searchButton = root.findByProps({ "aria-label": "Search" });
  act(() => searchButton.props.onClick());
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(focus).toHaveBeenCalledTimes(1);

  stories.mockResolvedValueOnce([row("search-result", "7")] as never);
  await act(async () =>
    root.findByType("form").props.onSubmit({ preventDefault() {} })
  );
  expect(stories).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        status: "Published",
        OR: [
          { title: { contains: "thoughtful" } },
          { excerpt: { contains: "thoughtful" } },
        ],
      }),
      take: 12,
    })
  );
  const dialog = root.findByType("dialog");
  expect(storyLinks(dialog).map(({ props }) => props.href)).toEqual([
    "https://search-result.example/post/search-result",
  ]);
  expect(
    dialog.findAllByType("span").map(({ children }) => children.join(""))
  ).toContain(" · 7 min read");
});

it("retains homepage view and story placement analytics", async () => {
  const sendBeacon = jest.fn(() => true);
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator"
  );
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { sendBeacon },
  });
  const environment = jest.replaceProperty(
    process.env,
    "NODE_ENV",
    "production"
  );

  try {
    stories.mockResolvedValueOnce(
      Array.from({ length: 8 }, (_, index) => row(`story-${index}`)) as never
    );
    trending.mockResolvedValueOnce([
      { post: row("popular"), views: 12 },
    ] as never);
    const homepage = await Homepage({});
    let rendered: ReturnType<typeof create>;
    await act(async () => {
      rendered = create(homepage);
    });
    for (const link of storyLinks(rendered!.root)) {
      link.props.onClick({ defaultPrevented: false });
    }

    expect(sendBeacon.mock.calls).toEqual([
      ["/api/homepage-engagement?event=view"],
      ...Array.from({ length: 6 }, () => [
        "/api/homepage-engagement?event=lead",
      ]),
      ...Array.from({ length: 2 }, () => [
        "/api/homepage-engagement?event=latest",
      ]),
    ]);
  } finally {
    environment.restore();
    if (originalNavigator) {
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    } else {
      Reflect.deleteProperty(globalThis, "navigator");
    }
  }
});
