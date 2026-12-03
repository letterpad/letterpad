"use client";

import { useState } from "react";

import type { UnsplashCoverPhoto } from "./cover-photo";

type Placement = "lead" | "row" | "popular";

function CoverContent({
  sources,
  photo,
  placement,
}: {
  sources: string[];
  photo?: UnsplashCoverPhoto;
  placement: Placement;
}) {
  const [index, setIndex] = useState(0);
  const src = sources[index];
  // New stories stay text-only until an appropriate photo has been selected.
  if (!src) return null;
  const showCredit = src === photo?.src;

  return (
    <figure
      className={`editorial-cover-group editorial-cover-group--${placement}`}
      data-story-cover-group=""
    >
      <div
        className={`editorial-cover editorial-cover--${placement}`}
        data-story-cover=""
        data-photo-id={showCredit ? photo.photoId : undefined}
      >
        <img
          key={src}
          alt=""
          src={src}
          loading={placement === "lead" ? "eager" : "lazy"}
          fetchPriority={placement === "lead" ? "high" : undefined}
          decoding="async"
          ref={(image) => {
            // Eager images can fail before React attaches the error handler.
            if (image?.complete && image.naturalWidth === 0)
              setIndex(index + 1);
          }}
          onError={() => setIndex(index + 1)}
        />
      </div>
      {showCredit && (
        <figcaption className="editorial-cover-credit">
          Photo:{" "}
          <a
            href={photo.photographerUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {photo.photographer}
          </a>{" "}
          /{" "}
          <a href={photo.photoUrl} target="_blank" rel="noopener noreferrer">
            Unsplash
          </a>
        </figcaption>
      )}
    </figure>
  );
}

export function StoryCover({
  storyId,
  src,
  images = [],
  photo,
  placement = "row",
}: {
  storyId: string;
  storyUrl?: string;
  title: string;
  description?: string;
  src?: string;
  images?: string[];
  photo?: UnsplashCoverPhoto;
  placement?: Placement;
}) {
  const sources = [
    ...new Set(
      [src, ...images, photo?.src].filter((value): value is string => !!value)
    ),
  ];
  return (
    <CoverContent
      key={`${storyId}:${sources.join("|")}`}
      sources={sources}
      photo={photo}
      placement={placement}
    />
  );
}
