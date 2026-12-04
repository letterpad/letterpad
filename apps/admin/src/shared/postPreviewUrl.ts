export function getPostPreviewUrl(siteUrl: string, postId: string) {
  if (!siteUrl.trim() || !postId) return null;
  if (
    /^[a-z][a-z\d+.-]*:/i.test(siteUrl.trim()) &&
    !/^https?:\/\//i.test(siteUrl.trim())
  )
    return null;
  try {
    const base = new URL(
      /^https?:\/\//i.test(siteUrl.trim())
        ? siteUrl.trim()
        : `https://${siteUrl.trim()}`
    );
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password
    )
      return null;
    return new URL(`/preview/${encodeURIComponent(postId)}`, base).href;
  } catch {
    return null;
  }
}
