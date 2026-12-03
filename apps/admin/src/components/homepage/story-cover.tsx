"use client";

import { useState } from "react";

import { coverTopic } from "./cover-topic";

const artwork: Record<string, string> = {
  writing: "/homepage/artwork/writing.webp",
  code: "/homepage/artwork/technology.webp",
  game: "/homepage/artwork/gaming.webp",
  food: "/homepage/artwork/food.webp",
  camera: "/homepage/artwork/photography.webp",
  landscape: "/homepage/artwork/travel.webp",
  science: "/homepage/artwork/science.webp",
  culture: "/homepage/artwork/culture.webp",
};

function CoverImage({
  sources,
  priority,
}: {
  sources: string[];
  priority: boolean;
}) {
  const [index, setIndex] = useState(0);
  const src = sources[index];

  if (!src) return null;

  return (
    <img
      key={src}
      alt=""
      src={src}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      ref={(image) => {
        // An eager image can fail before React attaches its error handler.
        if (image?.complete && image.naturalWidth === 0) setIndex(index + 1);
      }}
      onError={() => setIndex(index + 1)}
    />
  );
}

export function StoryCover({
  storyId,
  title,
  description,
  src,
  images = [],
  placement = "row",
}: {
  storyId: string;
  title: string;
  description?: string;
  src?: string;
  images?: string[];
  placement?: "lead" | "row" | "popular";
}) {
  const topic = coverTopic(title, description);
  const sources = [
    ...new Set([src, ...images].filter((value): value is string => !!value)),
  ];

  return (
    <div
      className={`editorial-cover editorial-cover--${placement}`}
      data-story-cover=""
    >
      <span
        className="editorial-cover-art"
        data-story-cover-art=""
        data-palette={topic.palette}
        data-cover-topic={topic.art}
        aria-hidden="true"
        style={{ backgroundImage: `url(${artwork[topic.art]})` }}
      />
      {!!sources.length && (
        <CoverImage
          key={`${storyId}:${sources.join("|")}`}
          sources={sources}
          priority={placement === "lead"}
        />
      )}
    </div>
  );
}
