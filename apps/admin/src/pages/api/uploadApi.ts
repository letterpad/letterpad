import multer from "multer";
import { NextApiRequest, NextApiResponse } from "next";

import { getServerSession } from "@/graphql/context";
import {
  IMediaUploadResult,
  NextApiRequestWithFormData,
  SessionData,
} from "@/graphql/types";
import { storeMediaUpload } from "@/lib/storeMediaUpload";
import logger from "@/shared/logger";

export const config = { api: { bodyParser: false } };
// Multer only needs the Node request stream for this middleware.
const parseUploads = multer().any() as unknown as (
  request: NextApiRequest,
  response: NextApiResponse,
  next: (error?: unknown) => void
) => void;

const failedUpload = (name: string, reason: string): IMediaUploadResult => ({
  src: "",
  error: `"${name}" ${reason}`,
  name,
  size: { width: 0, height: 0, type: "" },
});

export default async function uploadApi(
  req: NextApiRequestWithFormData,
  res: NextApiResponse
) {
  const session = (await getServerSession()) as unknown as {
    user: SessionData;
  } | null;
  if (!session?.user.id) return res.status(401).send("Unauthorized");

  await new Promise<void>((resolve, reject) => {
    parseUploads(req, res, (error) => (error ? reject(error) : resolve()));
  });

  const output: IMediaUploadResult[] = [];
  for (const file of req.files ?? []) {
    if (!file.mimetype.startsWith("image/")) {
      output.push(failedUpload(file.originalname, "is not an image."));
      continue;
    }
    try {
      output.push(await storeMediaUpload(session.user.id, file));
    } catch (error) {
      logger.error(error);
      output.push(failedUpload(file.originalname, "could not be uploaded."));
    }
  }
  return res.json(output);
}
