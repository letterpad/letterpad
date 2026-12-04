import { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth";

import { signPostPreview } from "@/lib/post-preview";
import { prisma } from "@/lib/prisma";
import {
  editablePostWhere,
  PUBLICATION_COOKIE,
  PUBLICATION_HEADER,
  resolvePublicationAccess,
} from "@/lib/publications";

import { options } from "./auth/[...nextauth]";

export default async function getHashFromPostId(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).end();

  const session = await getServerSession(req, res, options());
  const authorId = session?.user?.id;
  if (!authorId)
    return res.status(401).json({ error: "Sign in to preview a post." });
  const postId = req.query.id;
  const header = req.headers[PUBLICATION_HEADER];
  if (typeof postId !== "string" || Array.isArray(header)) {
    return res.status(400).json({ error: "Specify a post to preview." });
  }

  const access = await resolvePublicationAccess(
    prisma,
    authorId,
    header ?? null,
    req.cookies[PUBLICATION_COOKIE]
  );
  const post =
    access &&
    (await prisma.post.findFirst({
      where: {
        ...editablePostWhere(access, authorId),
        id: postId,
        status: { not: "trashed" },
      },
      select: { id: true },
    }));
  if (!access || !post)
    return res.status(404).json({ error: "Post not found." });
  return res.json({
    hash: signPostPreview({
      postId,
      publicationId: access.id,
      issuedBy: authorId,
    }),
  });
}
