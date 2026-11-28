import { timingSafeEqual } from "node:crypto";

import {
  getHomepageEngagement,
  incrementHomepageEngagement,
} from "@/lib/redis";

import { getRootUrl } from "@/shared/getRootUrl";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(getRootUrl()).origin;
  if (request.headers.get("origin") !== origin) {
    return new Response(null, { status: 403 });
  }

  const event = new URL(request.url).searchParams.get("event");
  if (
    event !== "view" &&
    event !== "lead" &&
    event !== "latest" &&
    event !== "recommendation"
  ) {
    return new Response(null, { status: 400 });
  }

  try {
    await incrementHomepageEngagement(event);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    !secret ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    return Response.json(await getHomepageEngagement(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Engagement report unavailable" },
      { status: 503 }
    );
  }
}
