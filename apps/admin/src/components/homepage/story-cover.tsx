"use client";

import { useState } from "react";

import { coverTopic } from "./cover-topic";

const illustrations: Record<string, string> = {
  code: "M25 25H135V95H25Z M25 40H135 M42 32H43 M51 32H52 M60 32H61 M62 53L47 66L62 79 M98 53L113 66L98 79 M87 50L73 82 M62 108H98 M80 95V108",
  game: "M46 44H114Q126 44 131 59L142 91Q146 109 132 108L108 90H52L28 108Q14 109 18 91L29 59Q34 44 46 44Z M45 58V80 M34 69H56 M108 60H109 M121 73H122 M68 53H92",
  food: "M25 65H135Q127 105 80 105Q33 105 25 65Z M42 112H118 M57 47Q47 37 57 24 M80 47Q70 37 80 24 M103 47Q93 37 103 24 M31 65Q80 49 129 65",
  camera:
    "M24 43H53L62 29H98L107 43H136V105H24Z M104 56H122 M103 74A23 23 0 1 1 57 74A23 23 0 1 1 103 74 M92 74A12 12 0 1 1 68 74A12 12 0 1 1 92 74",
  landscape:
    "M16 106L59 44L85 78L108 48L145 106Z M43 67L59 76L72 63 M97 64L108 72L119 64 M123 29A11 11 0 1 1 101 29A11 11 0 1 1 123 29 M28 115H132",
  science:
    "M65 24H95 M70 24V62L41 103Q36 113 49 113H111Q124 113 119 103L90 62V24 M57 83H103 M65 98H66 M89 91H90 M79 107H80 M112 39H132 M122 29V49",
  culture:
    "M34 30H126V108H34Z M49 47H111 M49 91L69 66L87 83L100 69L111 91Z M96 53A6 6 0 1 1 84 53A6 6 0 1 1 96 53 M58 119H102",
  writing:
    "M29 24H111V113H29Z M45 44H94 M45 58H88 M45 72H77 M45 96H65 M89 91L116 45L129 53L102 99L86 109Z M111 54L124 62",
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
      >
        <svg
          className="editorial-cover-illustration"
          viewBox="0 0 160 140"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={illustrations[topic.art]} />
        </svg>
        <span className="editorial-cover-copy">
          <span className="editorial-cover-topic">{topic.name}</span>
          <span className="editorial-cover-title">{title}</span>
        </span>
      </span>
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
