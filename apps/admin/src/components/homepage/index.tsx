import Link from "next/link";
import { getServerSession } from "next-auth";

import { getLetterpadCategories } from "@/components/website_v2/data";

import { Ads, AutoAds } from "@/app/ads";
import { ROLES } from "@/graphql/types";
import { options } from "@/pages/api/auth/[...nextauth]";

import { getHomepageStories, HomepageStory } from "./data";
import { EditorialFrame, EditorialIntro } from "./frame";
import { EditorialStoryRow, StoryDescription, StoryMeta } from "./story";
import { StoryCover } from "./story-cover";
import { HomepageStoryLink, HomepageView } from "./story-link";
import { EditorialTopicNav, populatedTopics } from "./topics";

function WeeklyStories({
  stories,
  ranked,
  canModerate,
}: {
  stories: HomepageStory[];
  ranked: boolean;
  canModerate: boolean;
}) {
  if (!stories.length) return null;
  return (
    <section className="editorial-weekly" aria-labelledby="weekly-stories">
      <h2 id="weekly-stories">
        {ranked ? "Most viewed this week" : "Discover stories"}
      </h2>
      {ranked && (
        <p className="editorial-weekly-note">
          Ranked by unique active readers over the past seven days.
        </p>
      )}
      <div className="editorial-weekly-grid">
        {stories.map((story) => (
          <article key={story.id}>
            <HomepageStoryLink
              href={story.url}
              prefetch={false}
              placement="lead"
              className="editorial-weekly-link"
            >
              <StoryCover
                storyId={story.id}
                title={story.title}
                src={story.cover}
                images={story.images}
                photo={story.photo}
                placement="grid"
              />
              <h3>{story.title}</h3>
            </HomepageStoryLink>
            <StoryDescription story={story} />
            <StoryMeta story={story} canModerate={canModerate} />
          </article>
        ))}
      </div>
    </section>
  );
}

function ReaderDiscovery() {
  return (
    <section
      className="editorial-discovery"
      aria-labelledby="editorial-discovery-label"
    >
      <h2 id="editorial-discovery-label">Explore a topic</h2>
      <p className="editorial-discovery-note">
        Find more independent writing by topic.
      </p>
      <Link className="editorial-more" href="/topics">
        Browse topics
      </Link>
    </section>
  );
}

export async function Homepage({ cursor }: { cursor?: string }) {
  const [
    { gridStories, gridIsRanked, latest, nextCursor },
    session,
    categories,
  ] = await Promise.all([
    getHomepageStories(cursor),
    getServerSession(options()),
    getLetterpadCategories(),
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
      <EditorialTopicNav
        availableTopics={populatedTopics(categories?.popularTags?.rows ?? [])}
      />
      {!cursor && (
        <WeeklyStories
          stories={gridStories}
          ranked={gridIsRanked}
          canModerate={canModerate}
        />
      )}
      <div className="editorial-stories" data-has-rail={!cursor || enableAd}>
        <div className="editorial-main-column">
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
            {!latest.length && !gridStories.length && (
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
            {!cursor && <ReaderDiscovery />}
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
