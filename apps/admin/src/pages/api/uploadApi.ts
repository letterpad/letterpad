import multer from "multer";
import { NextApiRequest, NextApiResponse } from "next";

import { getServerSession } from "next-auth";

import { NextApiRequestWithFormData } from "@/graphql/types";
import { prisma } from "@/lib/prisma";
import {
  PUBLICATION_COOKIE,
  PUBLICATION_HEADER,
  resolvePublicationAccess,
} from "@/lib/publications";

import { options } from "./auth/[...nextauth]";
import { storeMediaUpload } from "@/lib/storeMediaUpload";
import logger from "@/shared/logger";

export const config = { api: { bodyParser: false } };
// Multer only needs the Node request stream for this middleware.
const parseUploads = multer().any() as unknown as (
  request: NextApiRequest,
  response: NextApiResponse,
  next: (error?: unknown) => void
) => void;

export default async function uploadApi(
  req: NextApiRequestWithFormData,
  res: NextApiResponse
) {
  if (req.method !== "POST" && req.method !== "PUT") {
    res.setHeader("Allow", "POST, PUT");
    return res.status(405).end();
  }
  const session = await getServerSession(req, res, options());
  const authorId = session?.user?.id;
  if (!authorId) return res.status(401).send("Unauthorized");
  const header = req.headers[PUBLICATION_HEADER];
  if (Array.isArray(header)) return res.status(400).send("Invalid publication");
  const publicationAccess = await resolvePublicationAccess(
    prisma,
    authorId,
    header ?? null,
    req.cookies[PUBLICATION_COOKIE]
  );
  if (!publicationAccess)
    return res.status(403).send("Publication access required");

  await new Promise<void>((resolve, reject) => {
    parseUploads(req, res, (error) => (error ? reject(error) : resolve()));
  });

  const output: unknown[] = [];
  for (const file of req.files ?? []) {
    try {
      output.push(
        await storeMediaUpload(authorId, file, { publicationAccess })
      );
    } catch (error) {
      logger.error(error);
      output.push(error);
    }
  }
  return res.json(output);
}
