"use client";

import Link from "next/link";
import { ComponentProps, MouseEvent, useEffect, useRef } from "react";

type Placement = "lead" | "latest" | "recommendation";

function sendHomepageEvent(event: "view" | Placement) {
  if (process.env.NODE_ENV !== "production") return;
  const url = `/api/homepage-engagement?event=${event}`;
  if (!navigator.sendBeacon?.(url)) {
    void fetch(url, { method: "POST", keepalive: true }).catch(() => {});
  }
}

export function HomepageView() {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    sendHomepageEvent("view");
  }, []);
  return null;
}

type Props = ComponentProps<typeof Link> & { placement: Placement };

export function HomepageStoryLink({ placement, ...props }: Props) {
  function trackClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!event.defaultPrevented) sendHomepageEvent(placement);
  }

  return (
    <Link
      {...props}
      onClick={trackClick}
      onAuxClick={(event) => {
        if (event.button === 1) trackClick(event);
      }}
    />
  );
}
