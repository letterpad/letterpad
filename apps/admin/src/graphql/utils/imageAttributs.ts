import { IImageAttrsResult } from "../types";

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

  const re = /<img\s+[^>]*src="([^"]*)"[^>]*>/g;

  const htmlWithResponsiveImages = html.replace(re, (str, src) => {
    if (/\s+srcset\s*=/i.test(str)) return str;
    const attrs = getImageAttrs(src, sizes);
    if (Object.keys(attrs).length > 0) {
      let attrString = "";
      Object.keys(attrs).forEach((key) => {
        attrString += `${key}='${attrs[key]}' `;
      });
      return str.replace(`src="${src}"`, attrString);
    }
    return str;
  });
  return htmlWithResponsiveImages;
};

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
