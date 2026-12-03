import { getHomepageCoverPhotos } from "@/lib/redis";

import { getRootUrl } from "@/shared/getRootUrl";

type CoverPost = {
  id?: string;
  type?: string;
  cover_image?: string | null;
  cover_image_width?: number | null;
  cover_image_height?: number | null;
};

export async function getPostCover(post: CoverPost, isPublicClient: boolean) {
  const image = post.cover_image?.trim() || "";
  const legacyGenerated = /\/blog-images\/ai-generated-homepage\//i.test(image);
  // Keep the editor's saved fields intact. Public themes can use the same
  // selected cover as discovery without rewriting an author's post.
  if (
    (!image || legacyGenerated) &&
    isPublicClient &&
    post.type === "post" &&
    post.id
  ) {
    const photos = await getHomepageCoverPhotos([post.id]).catch(() => null);
    const photo = photos?.[post.id];
    if (photo)
      return {
        src: photo.src,
        width: 0,
        height: 0,
        credit: {
          photographer: photo.photographer,
          photographerUrl: photo.photographerUrl,
          source: "Unsplash",
          sourceUrl: photo.photoUrl,
        },
      };
  }
  const authoredImage = isPublicClient && legacyGenerated ? "" : image;
  const baseUrl = authoredImage.startsWith("/")
    ? getRootUrl().replace(/\/$/, "")
    : "";
  return {
    src: baseUrl + authoredImage,
    width: post.cover_image_width ?? 0,
    height: post.cover_image_height ?? 0,
    credit: undefined,
  };
}
