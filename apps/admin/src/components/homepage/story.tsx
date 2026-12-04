import { LetterpadLatestPostsQuery } from "letterpad-graphql";
import Link from "next/link";

import { AdminActions } from "@/components/website_v2/adminActions";

import type { UnsplashCoverPhoto } from "./cover-photo";
import { formatReadingTime } from "./reading-time";
import { StoryCover } from "./story-cover";
import { HomepageStoryLink } from "./story-link";

type EditorialStory = {
  id: string;
  title: string;
  url: string;
  cover?: string;
  photo?: UnsplashCoverPhoto;
  images?: string[];
  description?: string;
  publishedAt?: Date | string | null;
  author: string;
  authorId: string;
  authorHref: string;
  favourite?: boolean | null;
  readingTime: string;
};

export type TopicStoryRow = Extract<
  LetterpadLatestPostsQuery["letterpadLatestPosts"],
  { __typename: "PostsNode" }
>["rows"][number];

const publishedDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function StoryDescription({
  story,
}: {
  story: Pick<EditorialStory, "description">;
}) {
  return story.description?.trim() ? (
    <p className="editorial-excerpt">{story.description}</p>
  ) : null;
}

export function StoryMeta({
  story,
  canModerate,
}: {
  story: EditorialStory;
  canModerate?: boolean;
}) {
  const date = story.publishedAt ? new Date(story.publishedAt) : null;
  const validDate = date && Number.isFinite(date.getTime()) ? date : null;
  return (
    <div className="editorial-meta">
      <Link href={story.authorHref} prefetch={false}>
        {story.author}
      </Link>
      {story.readingTime && (
        <>
          <span aria-hidden="true">·</span>
          <span>{story.readingTime}</span>
        </>
      )}
      {validDate && (
        <>
          <span aria-hidden="true">·</span>
          <time dateTime={validDate.toISOString()}>
            {publishedDate.format(validDate)}
          </time>
        </>
      )}
      {canModerate && (
        <AdminActions
          id={story.id}
          authorId={story.authorId}
          banned={false}
          isFavourite={!!story.favourite}
        />
      )}
    </div>
  );
}

export function EditorialStoryRow({
  story,
  canModerate,
  trackHomepageClick,
}: {
  story: EditorialStory;
  canModerate?: boolean;
  trackHomepageClick?: boolean;
}) {
  return (
    <article>
      <div>
        <h3>
          {trackHomepageClick ? (
            <HomepageStoryLink
              href={story.url}
              prefetch={false}
              placement="latest"
            >
              {story.title}
            </HomepageStoryLink>
          ) : (
            <Link href={story.url} prefetch={false}>
              {story.title}
            </Link>
          )}
        </h3>
        <StoryDescription story={story} />
        <StoryMeta story={story} canModerate={canModerate} />
      </div>
      <StoryCover
        storyId={story.id}
        storyUrl={story.url}
        title={story.title}
        description={story.description}
        src={story.cover}
        photo={story.photo}
        images={story.images}
      />
    </article>
  );
}

export function EditorialTopicStory({
  post,
  canModerate,
}: {
  post: TopicStoryRow;
  canModerate?: boolean;
}) {
  const author = post.author;
  const siteUrl =
    post.publication?.site_url ||
    (author?.__typename === "Author" ? author.site_url : undefined);
  if (
    author?.__typename !== "Author" ||
    !siteUrl ||
    !author.username ||
    !post.slug
  )
    return null;
  let url: URL;
  try {
    url = new URL(post.slug, siteUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return (
    <EditorialStoryRow
      canModerate={canModerate}
      story={{
        id: post.id,
        title: post.title,
        url: url.href,
        cover: post.cover_image.src?.trim() || undefined,
        author: author.name || author.username,
        authorId: author.id,
        authorHref: `/@${encodeURIComponent(author.username)}`,
        favourite: author.favourite,
        description:
          post.sub_title?.trim() || post.excerpt?.trim() || undefined,
        publishedAt: post.publishedAt,
        readingTime: formatReadingTime(post.stats?.reading_time),
      }}
    />
  );
}
