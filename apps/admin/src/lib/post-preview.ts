import { createHmac, timingSafeEqual } from "node:crypto";

type Preview = {
  postId: string;
  publicationId: string;
  issuedBy: string;
  expiresAt: number;
};

const PREVIEW_LIFETIME = 60 * 60 * 1000;

function signature(payload: string) {
  const secret = process.env.SECRET_KEY || process.env.NEXTAUTH_SECRET;
  if (!secret)
    throw new Error("Post preview signing requires a server secret.");
  return createHmac("sha256", secret)
    .update("letterpad:post-preview:" + payload)
    .digest();
}

export function signPostPreview(data: Omit<Preview, "expiresAt">) {
  const payload = Buffer.from(
    JSON.stringify({ ...data, expiresAt: Date.now() + PREVIEW_LIFETIME })
  ).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

export function readPostPreview(token: string): Preview | null {
  if (token.length > 1024 || !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]{43}$/.test(token))
    return null;
  try {
    const [payload, encodedSignature] = token.split(".");
    const provided = Buffer.from(encodedSignature, "base64url");
    const expected = signature(payload);
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      return null;
    const preview: Preview = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    return preview.expiresAt > Date.now() ? preview : null;
  } catch {
    return null;
  }
}
