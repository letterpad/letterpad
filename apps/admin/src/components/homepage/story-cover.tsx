"use client";

import { useState } from "react";

function CoverImage({ src, priority }: { src: string; priority: boolean }) {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <img
      alt=""
      src={src}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      ref={(image) => {
        // An eager image can fail before React attaches its error handler.
        if (image?.complete && image.naturalWidth === 0) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}

export function StoryCover({
  storyId,
  src,
  placement = "row",
}: {
  storyId: string;
  src?: string;
  placement?: "lead" | "row" | "popular";
}) {
  let hash = 0;
  for (let index = 0; index < storyId.length; index++) {
    hash = (Math.imul(hash, 31) + storyId.charCodeAt(index)) >>> 0;
  }

  return (
    <div
      className={`editorial-cover editorial-cover--${placement}`}
      data-story-cover=""
    >
      <span
        className="editorial-cover-art"
        data-story-cover-art=""
        data-palette={hash % 4}
        aria-hidden="true"
      >
        <span>Letterpad</span>
      </span>
      {src && (
        <CoverImage key={src} src={src} priority={placement === "lead"} />
      )}
    </div>
  );
}
