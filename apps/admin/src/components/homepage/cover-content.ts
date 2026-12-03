import { load } from "cheerio";

export function storyDescription(subtitle = "", excerpt = "", html = "") {
  for (const value of [subtitle, excerpt]) {
    if (value.trim()) {
      const $ = load(value.slice(0, 4000));
      $("script, style").remove();
      const text = $.root().text().replace(/\s+/g, " ").trim();
      if (text) return text.slice(0, 500);
    }
  }
  const $ = load(html.slice(0, 250_000));
  $("script, style, nav, figcaption, table, h1, h2, h3").remove();
  const paragraphs = $("p")
    .toArray()
    .map((p) => $(p).text().replace(/\s+/g, " ").trim());
  return (
    paragraphs.find((text) => text.length >= 40) ||
    paragraphs.find(Boolean) ||
    ""
  ).slice(0, 500);
}

function imageUrl(value: string, base: string) {
  try {
    const url = new URL(value.trim(), base);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password)
      return url.href;
  } catch {
    return;
  }
}

// Read stored article HTML only; never fetch a story or image during rendering.
export function storyImages(cover: string, html: string, base: string) {
  const images: string[] = [];
  const add = (value: string) => {
    const url = value && imageUrl(value, base);
    if (url && !images.includes(url)) images.push(url);
  };
  add(cover);
  const $ = load((html || "").slice(0, 250_000));
  $("img[src]").each((_, image) => {
    if (images.length >= 3) return false;
    const element = $(image);
    if (element.attr("aria-hidden") === "true") return;
    // Skip explicitly small icons, badges, and tracking pixels.
    for (const dimension of ["width", "height"]) {
      const value = Number.parseFloat(element.attr(dimension) || "");
      if (Number.isFinite(value) && value < 240) return;
    }
    add(element.attr("src") || "");
  });
  return images;
}
