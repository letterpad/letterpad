import { IImageAttrsResult } from "../types";
import { parseFragment, serializeOuter } from "parse5";

export const getImageAttrs = (
  src: string,
  sizes?: number[],
  srcSizes?: string
): IImageAttrsResult => {
  if (!src) return {};
  if (src.startsWith("data")) return { src };
  if (!sizes) sizes = [480, 720, 960, 1200, 1440, 1600, 2000];
  if (!srcSizes) srcSizes = `(max-width: 720px) 100vw, 720px`;
  const base64Url = makeCloudinaryUrl(src, 30);
  if (src.startsWith("/")) {
    return {
      src,
      loading: "lazy",
    };
  }
  if (!src.startsWith("http")) {
    return { src, loading: "lazy" };
  }
  const url = new URL(src);

  if (url.hostname.includes("cloudinary")) {
    const srcSet = sizes.map((w) => makeCloudinaryImage(src, w)).join(", ");
    return {
      src: base64Url,
      sizes: srcSizes,
      srcSet: srcSet,
      loading: "lazy",
    };
  }

  if (url.hostname.includes("unsplash")) {
    const srcSet = sizes.map((w) => makeUnsplashImage(src, w)).join(", ");
    return {
      src,
      sizes: srcSizes,
      srcSet: srcSet,
      loading: "lazy",
    };
  }
  return {
    src,
    loading: "lazy",
  };
};

export const setResponsiveImages = (html: string, sizes?: number[]) => {
  if (!sizes) sizes = [480, 720, 960, 1200, 1440, 1600, 2000];
  const fragment = parseFragment(html, { sourceCodeLocationInfo: true });
  const replacements: { start: number; end: number; html: string }[] = [];
  const visit = (node: any) => {
    if (node.tagName === "img" && node.sourceCodeLocation) {
      const attrs = node.attrs as { name: string; value: string }[];
      const get = (name: string) =>
        attrs.find((attr) => attr.name === name)?.value;
      const src = get("src");
      const existingSrcset = get("srcset");
      if (
        src &&
        (!existingSrcset || isLegacyThumbnailSrcset(src, existingSrcset))
      ) {
        // Recreate old Letterpad placeholders from the higher quality `src`
        // when possible. Cloudinary's 30px `src` is itself a placeholder, so
        // recover the asset origin from its matching old 30px srcset URL.
        const responsiveSource = existingSrcset
          ? originalImageUrl(src, existingSrcset)
          : src;
        const responsive = getImageAttrs(responsiveSource, sizes);
        if (Object.keys(responsive).length) {
          const set = (name: string, value: string) => {
            const existing = attrs.find((attr) => attr.name === name);
            if (existing) existing.value = value;
            else attrs.push({ name, value });
          };
          for (const [name, value] of Object.entries(responsive)) {
            set(name.toLowerCase(), String(value));
          }
          const location = node.sourceCodeLocation;
          replacements.push({
            start: location.startOffset,
            end: location.endOffset,
            html: serializeOuter(node),
          });
        }
      }
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(fragment);
  for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
    html =
      html.slice(0, replacement.start) +
      replacement.html +
      html.slice(replacement.end);
  }
  return html;
};

/** Replace only the old single-URL thumbnail srcset emitted by Letterpad. */
function isLegacyThumbnailSrcset(src: string, srcset: string): boolean {
  const candidate = srcset.trim();
  // Author supplied srcsets have descriptors or multiple candidates.
  if (!candidate || /\s/.test(candidate)) return false;
  try {
    const source = new URL(src);
    const thumbnail = new URL(candidate);
    if (
      source.hostname.includes("cloudinary") &&
      thumbnail.hostname === source.hostname
    ) {
      const sourceAsset = source.pathname.match(
        /^(.*?\/v1\/blog-images\/)(.*)$/
      );
      const thumbAsset = thumbnail.pathname.match(
        /^(.*?\/v1\/blog-images\/)(.*)$/
      );
      const width = thumbnail.pathname.match(
        /(?:^|[,/])w_(\d+)(?:[,/]|$)/
      )?.[1];
      return Boolean(
        sourceAsset &&
          thumbAsset &&
          sourceAsset[2] === thumbAsset[2] &&
          width &&
          Number(width) <= 30
      );
    }
    if (
      source.hostname.includes("unsplash") &&
      thumbnail.hostname === source.hostname &&
      source.pathname === thumbnail.pathname
    ) {
      const width = Number(thumbnail.searchParams.get("w"));
      return Number.isFinite(width) && width > 0 && width <= 30;
    }
  } catch {
    return false;
  }
  return false;
}

function originalImageUrl(src: string, srcset: string): string {
  try {
    const source = new URL(src);
    const thumbnail = new URL(srcset.trim());
    if (
      source.hostname.includes("cloudinary") &&
      thumbnail.hostname === source.hostname
    ) {
      const sourceAsset = source.pathname.match(
        /^(.*?)\/v1\/blog-images\/(.*)$/
      );
      const thumbAsset = thumbnail.pathname.match(
        /^(.*?)\/v1\/blog-images\/(.*)$/
      );
      if (sourceAsset && thumbAsset && sourceAsset[2] === thumbAsset[2]) {
        return `${source.origin}${sourceAsset[1]}/v1/blog-images/${sourceAsset[2]}`;
      }
    }
  } catch {
    // Let getImageAttrs preserve malformed and non-HTTP sources as-is.
  }
  return src;
}

function makeCloudinaryImage(src: string, width: number) {
  return `${makeCloudinaryUrl(src, width)} ${width}w`;
}

export function makeCloudinaryUrl(src, width): string {
  const replace = /image\/upload\/(.*)\/blog-images/;
  const url = src.replace(
    replace,
    `image/upload/q_auto,f_auto,w_${width}/v1/blog-images`
  );

  return url;
}

export function makeUnsplashImage(src: string, width: number, extras = "") {
  return `${makeUnsplashUrl(src, width, extras)} ${width}w`;
}

export function makeUnsplashUrl(src: string, width: number, extras = "") {
  const url = new URL(src.replaceAll("&amp;", "&"));
  url.searchParams.set("w", String(width));
  url.searchParams.set("auto", "format");
  url.searchParams.set("lossless", "true");
  return `${url.origin}${url.pathname}${url.search}${extras}`;
}
