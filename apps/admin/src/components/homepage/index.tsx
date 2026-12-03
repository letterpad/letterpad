import Link from "next/link";
import { getServerSession } from "next-auth";

import { Ads, AutoAds } from "@/app/ads";
import { ROLES } from "@/graphql/types";
import { options } from "@/pages/api/auth/[...nextauth]";

import { getHomepageStories, HomepageStory } from "./data";
import { EditorialFrame, EditorialIntro } from "./frame";
import type { HomepageRecommendations } from "./recommendations";
import { EditorialStoryRow, StoryDescription, StoryMeta } from "./story";
import { StoryCover } from "./story-cover";
import { HomepageStoryLink, HomepageView } from "./story-link";
import { EditorialTopicNav } from "./topics";

function LeadStory({
  story,
  isPick,
  canModerate,
}: {
  story: HomepageStory;
  isPick: boolean;
  canModerate: boolean;
}) {
  return (
    <section className="editorial-lead" aria-labelledby="editorial-lead-label">
      <h2 id="editorial-lead-label">
        {isPick ? "Editor’s pick" : "Latest story"}
      </h2>
      <article>
        <StoryCover
          storyId={story.id}
          storyUrl={story.url}
          title={story.title}
          src={story.cover}
          images={story.images}
          photo={story.photo}
          placement="lead"
        />
        <HomepageStoryLink
          href={story.url}
          prefetch={false}
          className="editorial-lead-link"
          placement="lead"
        >
          <h3>{story.title}</h3>
        </HomepageStoryLink>
        <StoryDescription story={story} />
        <StoryMeta story={story} canModerate={canModerate} />
      </article>
    </section>
  );
}

function ReaderDiscovery({
  recommendations,
}: {
  recommendations: HomepageRecommendations<HomepageStory>;
}) {
  const popular = recommendations.kind === "popular";

  return (
    <section
      className="editorial-discovery"
      aria-labelledby="editorial-discovery-label"
    >
      <h2 id="editorial-discovery-label">
        {popular ? "Popular with readers" : "Explore a topic"}
      </h2>
      <p className="editorial-discovery-note">
        {popular
          ? "Substantive posts with the most engaged visits over the last two weeks."
          : "Find more independent writing by topic."}
      </p>
      {recommendations.stories.length ? (
        <ul>
          {recommendations.stories.map((story) => (
            <li key={story.id}>
              <div>
                <h3>
                  <HomepageStoryLink
                    href={story.url}
                    prefetch={false}
                    placement="recommendation"
                  >
                    {story.title}
                  </HomepageStoryLink>
                </h3>
                <StoryDescription story={story} />
                <StoryMeta story={story} />
              </div>
              <StoryCover
                storyId={story.id}
                storyUrl={story.url}
                title={story.title}
                description={story.description}
                src={story.cover}
                photo={story.photo}
                images={story.images}
                placement="popular"
              />
            </li>
          ))}
        </ul>
      ) : (
        <Link className="editorial-more" href="/topics">
          Browse topics
        </Link>
      )}
    </section>
  );
}

export async function Homepage({ cursor }: { cursor?: string }) {
  const [{ lead, leadIsPick, recommendations, latest, nextCursor }, session] =
    await Promise.all([
      getHomepageStories(cursor),
      getServerSession(options()),
    ]);
  const canModerate = session?.user?.role === ROLES.ADMIN;
  const clientId = process.env.ADSENSE_CLIENT_ID;
  const adSlot = process.env.LETTERPAD_HOMEPAGE_AD_SLOT;
  const enableAd = !!clientId && !!adSlot && !cursor;

  return (
    <EditorialFrame section="discover">
      {clientId && <AutoAds clientId={clientId} />}
      <HomepageView key={cursor ?? "first"} />
      <EditorialIntro
        title="Discover independent writing"
        description="Read stories from writers across Letterpad."
      />
      <EditorialTopicNav />
      <div className="editorial-stories" data-has-rail={!cursor || enableAd}>
        <div className="editorial-main-column">
          {lead && (
            <LeadStory
              story={lead}
              isPick={leadIsPick}
              canModerate={canModerate}
            />
          )}
          <section
            className="editorial-latest"
            aria-labelledby="latest-stories"
          >
            <h2 id="latest-stories">Latest stories</h2>
            {latest.map((story) => (
              <EditorialStoryRow
                key={story.id}
                story={story}
                trackHomepageClick
                canModerate={canModerate}
              />
            ))}
            {!latest.length && !lead && (
              <p className="editorial-meta">
                {cursor
                  ? "You’ve reached the end of the latest stories."
                  : "Stories will appear here as writers publish them."}
              </p>
            )}
            {nextCursor && (
              <Link
                className="editorial-more"
                href={{
                  pathname: "/",
                  query: { before: nextCursor },
                  hash: "latest-stories",
                }}
              >
                Older stories
              </Link>
            )}
            {cursor && (
              <Link className="editorial-more" href="/#latest-stories">
                Back to latest
              </Link>
            )}
          </section>
        </div>
        {(!cursor || enableAd) && (
          <aside className="editorial-rail" aria-label="More from Letterpad">
            {!cursor && <ReaderDiscovery recommendations={recommendations} />}
            {enableAd && (
              <div className="editorial-ad">
                <p>Advertisement</p>
                <Ads clientId={clientId!} slot={adSlot!} />
              </div>
            )}
          </aside>
        )}
      </div>
    </EditorialFrame>
  );
}
