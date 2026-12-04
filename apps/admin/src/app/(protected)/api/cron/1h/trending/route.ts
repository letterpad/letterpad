import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

import { refreshWeeklyArticleReaders } from "@/components/homepage/refresh-weekly-readers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET || process.env.LETTERPAD_SSO_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") || "");
  if (
    !secret ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return new Response(null, { status: 401 });
  try {
    const result = await refreshWeeklyArticleReaders();
    revalidateTag("trendingPosts");
    return NextResponse.json({ success: true, ...result });
  } catch {
    return NextResponse.json({ success: false }, { status: 503 });
  }
}
