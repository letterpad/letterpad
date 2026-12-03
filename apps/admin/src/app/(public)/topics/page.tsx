import { EditorialIntro } from "@/components/homepage/frame";
import {
  EditorialTopicNav,
  populatedTopics,
  topicHref,
} from "@/components/homepage/topics";
import { ClickAndTrack } from "@/components/website_v2/click";
import { getLetterpadCategories } from "@/components/website_v2/data";

import { EventAction, EventCategory } from "@/track";

export default async function TopicsPage() {
  const response = await getLetterpadCategories();
  const topics = populatedTopics(response?.popularTags?.rows ?? []);

  return (
    <>
      <EditorialIntro
        title="Topics"
        description="Browse stories by topic from writers across Letterpad."
      />
      <EditorialTopicNav current="topics" availableTopics={topics} />
      <ul className="editorial-topic-directory" aria-label="All topics">
        {topics.map(({ title, slug, count }) => (
          <li key={slug}>
            <ClickAndTrack
              href={topicHref(slug)}
              trackOptions={{
                eventAction: EventAction.Click,
                eventCategory: EventCategory.Topic,
                eventLabel: title,
              }}
            >
              <h2>{title}</h2>
              {typeof count === "number" && (
                <span className="editorial-meta">
                  {count} {count === 1 ? "story" : "stories"}
                </span>
              )}
            </ClickAndTrack>
          </li>
        ))}
      </ul>
    </>
  );
}
