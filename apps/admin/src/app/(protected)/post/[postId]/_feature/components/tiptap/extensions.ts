import { Extension, mergeAttributes, Node } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Placeholder from "@tiptap/extension-placeholder";
import Youtube from "@tiptap/extension-youtube";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import katex from "katex";
import { common, createLowlight } from "lowlight";

import CodeBlockView from "./code-block-view";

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
      ])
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

const lowlight = createLowlight(common);
lowlight.register({ dockerfile });
lowlight.registerAlias({
  dockerfile: ["docker"],
  javascript: ["js", "jsx"],
  shell: ["bash", "sh"],
  typescript: ["ts", "tsx"],
  xml: ["html", "markup"],
});

const LegacyCodeBlock = CodeBlockLowlight.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      lowlight,
      defaultLanguage: "plaintext",
      languageClassPrefix: "language-",
      exitOnTripleEnter: true,
      exitOnArrowDown: true,
      exitOnArrowUp: true,
      enableTabIndentation: false,
      tabSize: 4,
      HTMLAttributes: {},
    };
  },
  addAttributes() {
    const parent = this.parent?.() ?? {};
    const parentLanguage =
      (parent as { language?: Record<string, unknown> }).language ?? {};
    return {
      ...parent,
      language: {
        ...parentLanguage,
        parseHTML: (element: HTMLElement) => {
          const languageFrom = (candidate: Element | null) => {
            const className = candidate?.getAttribute("class") ?? "";
            return (
              className
                .split(/\s+/)
                .find(
                  (name) =>
                    name.startsWith("language-") || name.startsWith("lang-")
                )
                ?.replace(/^(?:language-|lang-)/, "") ?? null
            );
          };
          // TinyMCE sometimes writes a stale language on <code> while the
          // actual language is on <pre>. Keep the parent value authoritative.
          return (
            languageFrom(element) ?? languageFrom(element.querySelector("code"))
          );
        },
        rendered: false,
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
});

export const extensions = [
  StarterKit.configure({
    codeBlock: false,
    link: { openOnClick: false, HTMLAttributes: { target: null, rel: null } },
  }),
  LegacyCodeBlock,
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
  const blockTags = new Set([
    "p",
    "div",
    "blockquote",
    "pre",
    "ul",
    "ol",
    "li",
    "hr",
    "figure",
    "nav",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "img",
  ]);
  const inlineOnlyContainers = new Set(["li", "blockquote"]);
  const aliases: Record<string, string> = {
    b: "strong",
    i: "em",
    del: "s",
    strike: "s",
  };
  const markRanks: Record<string, number> = {
    strong: 0,
    b: 0,
    em: 1,
    i: 1,
    u: 2,
    s: 3,
    del: 3,
    strike: 3,
    code: 4,
    a: 5,
  };
  const markNames = new Set(Object.keys(markRanks));
  const marksFor = (marks: Array<{ tag: string; attrs: unknown[] }>) =>
    marks
      .map((mark) => ({ ...mark, tag: aliases[mark.tag] ?? mark.tag }))
      .sort((a, b) => markRanks[a.tag] - markRanks[b.tag]);
  const markKey = (marks: Array<{ tag: string; attrs: unknown[] }>) =>
    JSON.stringify(marksFor(marks));
  type InlineRun =
    | {
        kind: "text";
        text: string;
        marks: Array<{ tag: string; attrs: unknown[] }>;
      }
    | { kind: "break"; marks: Array<{ tag: string; attrs: unknown[] }> }
    | {
        kind: "node";
        node: unknown;
        marks: Array<{ tag: string; attrs: unknown[] }>;
      };
  const encodeInlineNodes = (
    nodes: ChildNode[],
    activeMarks: Array<{ tag: string; attrs: unknown[] }> = []
  ): unknown[] => {
    const output: InlineRun[] = [];
    const canonicalMarks = marksFor(activeMarks);
    const append = (run: InlineRun) => {
      const previous = output[output.length - 1];
      if (
        run.kind === "text" &&
        previous?.kind === "text" &&
        markKey(previous.marks) === markKey(run.marks)
      ) {
        previous.text += run.text;
      } else {
        output.push(run);
      }
    };
    for (const node of nodes) {
      if (node.nodeType === 3) {
        append({
          kind: "text",
          text: node.textContent ?? "",
          marks: canonicalMarks,
        });
      } else if (
        node instanceof Element &&
        markNames.has(node.tagName.toLowerCase())
      ) {
        const tag = node.tagName.toLowerCase();
        const attrs = Array.from(node.attributes)
          .map(({ name, value }) => [name, value])
          .sort(([a], [b]) => a.localeCompare(b));
        encodeInlineNodes(Array.from(node.childNodes), [
          ...activeMarks,
          { tag, attrs },
        ]).forEach((value) => append(value as InlineRun));
      } else if (
        node instanceof Element &&
        node.tagName.toLowerCase() === "br"
      ) {
        append({ kind: "break", marks: canonicalMarks });
      } else if (node instanceof Element) {
        append({ kind: "node", node: encode(node), marks: canonicalMarks });
      }
    }
    return output;
  };
  const encodeChildren = (parent: Element): unknown[] => {
    const children = Array.from(parent.childNodes);
    const parentTag = parent.tagName.toLowerCase();
    if (parentTag === "pre" || parentTag === "code") {
      return children.map(encode);
    }
    if (parentTag === "ul" || parentTag === "ol") {
      return children
        .filter((node) => !(node.nodeType === 3 && !node.textContent?.trim()))
        .map(encode);
    }
    if (/^(p|h[1-6]|figcaption)$/.test(parentTag)) {
      return encodeInlineNodes(children);
    }
    if (!inlineOnlyContainers.has(parentTag)) {
      return children.map(encode);
    }

    const result: unknown[] = [];
    let inline: ChildNode[] = [];
    const flushInline = () => {
      while (
        inline[0]?.nodeType === 3 &&
        /^[\t\n\f\r ]*$/.test(inline[0].textContent ?? "")
      )
        inline.shift();
      while (
        inline.at(-1)?.nodeType === 3 &&
        /^[\t\n\f\r ]*$/.test(inline.at(-1)!.textContent ?? "")
      )
        inline.pop();
      if (!inline.length) return;
      if (
        inline.every((node) => node.nodeType === 3 && !node.textContent?.trim())
      ) {
        inline = [];
        return;
      }
      const wrapper = document.createElement("p");
      for (const node of inline) wrapper.append(node.cloneNode(true));
      result.push(encode(wrapper));
      inline = [];
    };
    children.forEach((node) => {
      if (
        node instanceof Element &&
        blockTags.has(node.tagName.toLowerCase())
      ) {
        flushInline();
        result.push(encode(node));
      } else {
        inline.push(node);
      }
    });
    flushInline();
    return result;
  };
  const encode = (node: ChildNode): unknown => {
    if (!(node instanceof Element)) return [node.nodeType, node.textContent];
    const tag = node.tagName.toLowerCase();
    const attributes = Array.from(node.attributes)
      .map(({ name, value }) => [name, value])
      .sort(([a], [b]) => a.localeCompare(b));
    return [aliases[tag] ?? tag, attributes, encodeChildren(node)];
  };
  const encodeRoot = (): unknown[] => {
    const children = Array.from(template.content.childNodes);
    const result: unknown[] = [];
    let inline: ChildNode[] = [];
    const flushInline = () => {
      while (
        inline[0]?.nodeType === 3 &&
        /^[\t\n\f\r ]*$/.test(inline[0].textContent ?? "")
      )
        inline.shift();
      while (
        inline.at(-1)?.nodeType === 3 &&
        /^[\t\n\f\r ]*$/.test(inline.at(-1)!.textContent ?? "")
      )
        inline.pop();
      if (!inline.length) return;
      if (
        inline.every((node) => node.nodeType === 3 && !node.textContent?.trim())
      ) {
        inline = [];
        return;
      }
      const paragraph = document.createElement("p");
      inline.forEach((node) => paragraph.append(node.cloneNode(true)));
      result.push(encode(paragraph));
      inline = [];
    };
    const isBlock = (node: ChildNode) =>
      node instanceof Element && blockTags.has(node.tagName.toLowerCase());
    children.forEach((node) => {
      if (isBlock(node)) {
        flushInline();
        result.push(encode(node));
      } else {
        inline.push(node);
      }
    });
    flushInline();
    return result;
  };
  return JSON.stringify(encodeRoot());
}
