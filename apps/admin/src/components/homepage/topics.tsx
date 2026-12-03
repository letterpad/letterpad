import Link from "next/link";

import { beautifyTopic, TOPIC_PREFIX } from "@/shared/utils";

export const editorialTopics = [
  { title: "Technology", slug: "_topic_technology" },
  { title: "Culture", slug: "_topic_entertainment" },
  { title: "Travel", slug: "_topic_travel-&-adventure" },
  { title: "Photography", slug: "_topic_photography" },
  { title: "Writing", slug: "_topic_literature" },
];

export function decodeTopicSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function editorialTopicKey(slug: string) {
  const key = slug.toLowerCase();
  return (
    editorialTopics.find(
      (topic) =>
        topic.slug === key || topic.slug.slice(TOPIC_PREFIX.length) === key
    )?.slug ?? key
  );
}

export function topicTitle(slug: string) {
  return (
    editorialTopics.find((topic) => topic.slug === editorialTopicKey(slug))
      ?.title ?? beautifyTopic(slug)
  );
}

export function topicHref(slug: string) {
  return `/tag/${encodeURIComponent(slug)}`;
}

export type EditorialTopic = { title: string; slug: string; count: number };

export function populatedTopics(
  rows: ReadonlyArray<{ slug: string; count?: number | null }>
): EditorialTopic[] {
  const sections = new Map<string, EditorialTopic>();
  for (const row of rows) {
    const slug = decodeTopicSlug(row.slug.split("/").pop() ?? "");
    if (!slug || slug === TOPIC_PREFIX || !(row.count && row.count > 0))
      continue;
    const key = editorialTopicKey(slug);
    sections.set(key, { title: topicTitle(slug), slug, count: row.count });
  }
  return [...sections.values()];
}

export function EditorialTopicNav({
  current,
  availableTopics,
}: {
  current?: { slug: string } | "topics";
  availableTopics: EditorialTopic[];
}) {
  const slug = typeof current === "object" ? current.slug : undefined;
  const selected = slug ? editorialTopicKey(slug) : undefined;
  const topics = editorialTopics.filter((topic) =>
    availableTopics.some(
      (available) => editorialTopicKey(available.slug) === topic.slug
    )
  );
  const activeTopic = availableTopics.find(
    (topic) => editorialTopicKey(topic.slug) === selected
  );
  if (activeTopic && !topics.some((topic) => topic.slug === selected))
    topics.push(activeTopic);

  return (
    <nav className="editorial-topics" aria-label="Story topics">
      <Link href="/" aria-current={current === undefined ? "page" : undefined}>
        All stories
      </Link>
      {topics.map((topic) => (
        <Link
          key={topic.slug}
          href={topicHref(
            slug && topic.slug.toLowerCase() === selected ? slug : topic.slug
          )}
          prefetch={false}
          aria-current={
            topic.slug.toLowerCase() === selected ? "page" : undefined
          }
        >
          {topic.title}
        </Link>
      ))}
      <Link
        href="/topics"
        aria-current={current === "topics" ? "page" : undefined}
      >
        All topics
      </Link>
    </nav>
  );
}
