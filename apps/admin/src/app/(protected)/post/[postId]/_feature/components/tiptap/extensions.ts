import { Extension, Node, mergeAttributes } from "@tiptap/core";
import Placeholder from "@tiptap/extension-placeholder";
import Youtube from "@tiptap/extension-youtube";
import StarterKit from "@tiptap/starter-kit";
import katex from "katex";

const imageAttributes = {
  src: { default: null },
  alt: { default: null },
  width: { default: null },
  height: { default: null },
  title: { default: null },
  loading: { default: null },
  srcset: { default: null },
  sizes: { default: null },
};

const Image = Node.create({
  name: "image",
  group: "block",
  draggable: true,
  atom: true,
  addAttributes: () => imageAttributes,
  parseHTML: () => [{ tag: "img[src]" }],
  renderHTML: ({ HTMLAttributes }) => ["img", HTMLAttributes],
});

const CaptionedImage = Node.create({
  name: "captionedImage",
  group: "block",
  draggable: true,
  content: "inline*",
  addAttributes() {
    const attributes = Object.fromEntries(
      Object.keys(imageAttributes).map((name) => [
        name,
        {
          default: null,
          parseHTML: (element: HTMLElement) =>
            element.querySelector("img")?.getAttribute(name) ?? null,
        },
      ]),
    );
    return {
      ...attributes,
      figureClass: {
        default: null,
        rendered: false,
        parseHTML: (element: HTMLElement) =>
          element.className.trim() === "image" ? element.className : null,
      },
    };
  },
  parseHTML: () => [
    {
      tag: "figure",
      getAttrs: (element) =>
        element.querySelector("img[src]") && element.querySelector("figcaption")
          ? null
          : false,
      contentElement: "figcaption",
    },
  ],
  renderHTML: ({ node, HTMLAttributes }) => [
    "figure",
    node.attrs.figureClass ? { class: node.attrs.figureClass } : {},
    ["img", HTMLAttributes],
    ["figcaption", 0],
  ],
});

const Formula = Node.create({
  name: "formula",
  priority: 110,
  group: "block",
  atom: true,
  addAttributes: () => ({
    latex: {
      default: "",
      parseHTML: (element: HTMLElement) => element.dataset.latex,
      renderHTML: ({ latex }) => ({ "data-latex": latex }),
    },
  }),
  parseHTML: () => [{ tag: "p.letterpad-katex[data-latex]", priority: 1000 }],
  renderHTML: ({ HTMLAttributes }) => [
    "p",
    mergeAttributes({ class: "letterpad-katex" }, HTMLAttributes),
  ],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "lp-formula";
      dom.contentEditable = "false";
      katex.render(node.attrs.latex, dom, { throwOnError: false });
      return { dom };
    };
  },
});

const Anchors = Extension.create({
  name: "letterpadAnchors",
  addGlobalAttributes: () => [
    { types: ["heading"], attributes: { id: { default: null } } },
  ],
});

const Contents = Node.create({
  name: "contents",
  group: "block",
  content: "bulletList",
  parseHTML: () => [{ tag: "nav[data-letterpad-contents]" }],
  renderHTML: () => [
    "nav",
    { "data-letterpad-contents": "", "aria-label": "Table of contents" },
    0,
  ],
});

export const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, HTMLAttributes: { target: null, rel: null } },
  }),
  Placeholder.configure({ placeholder: "Write your story here…" }),
  Youtube.configure({ controls: true }),
  Image,
  CaptionedImage,
  Formula,
  Anchors,
  Contents,
];

export function comparableHtml(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  const encode = (node: ChildNode): unknown => {
    if (!(node instanceof Element)) return [node.nodeType, node.textContent];
    const aliases: Record<string, string> = { b: "strong", i: "em" };
    const tag = node.tagName.toLowerCase();
    const attributes = Array.from(node.attributes)
      .map(({ name, value }) => [name, value])
      .sort(([a], [b]) => a.localeCompare(b));
    return [
      aliases[tag] ?? tag,
      attributes,
      Array.from(node.childNodes, encode),
    ];
  };
  return JSON.stringify(
    Array.from(template.content.childNodes)
      .filter((node) => node.nodeType !== 3 || node.textContent?.trim())
      .map(encode),
  );
}
