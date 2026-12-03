import { timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { incrementArticleView } from "@/lib/redis";

import { getRootUrl } from "@/shared/getRootUrl";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.LETTERPAD_SSO_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") || "");
  if (
    !secret ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return new Response(null, { status: 401 });
  }
  let data: { postId?: unknown; host?: unknown };
  try {
    data = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (
    typeof data.postId !== "string" ||
    !/^[\w-]{1,100}$/.test(data.postId) ||
    typeof data.host !== "string" ||
    !/^[a-zA-Z0-9.-]+$/.test(data.host)
  ) {
    return new Response(null, { status: 400 });
  }
  const post = await prisma.post.findFirst({
    where: {
      id: data.postId,
      type: "post",
      status: "published",
      banned: false,
      publishedAt: { lte: new Date() },
    },
    select: {
      id: true,
      author: {
        select: {
          username: true,
          domain: { select: { name: true, mapped: true } },
        },
      },
    },
  });
  if (!post?.author) return new Response(null, { status: 404 });
  const host = data.host.toLowerCase().replace(/^www\./, "");
  const allowed = new Set([
    `${post.author.username}.${new URL(getRootUrl()).hostname}`,
  ]);
  const domain = post.author.domain;
  if (domain?.mapped)
    allowed.add(domain.name.toLowerCase().replace(/^www\./, ""));
  if (!allowed.has(host)) return new Response(null, { status: 403 });
  try {
    await incrementArticleView(post.id);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
