"use client";

import type { JSONContent } from "@tiptap/core";
import { BubbleMenuPlugin } from "@tiptap/extension-bubble-menu";
import { EditorContent, useEditor } from "@tiptap/react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import "./composer.css";
import "katex/dist/katex.min.css";

import { comparableHtml, extensions } from "./extensions";
import { normalizeLegacyHtml } from "./legacy-html-compatibility.cjs";
import { codeBlockLanguages } from "./code-block-languages";

type Image = {
  src: string;
  alt?: string | null;
  credit?: string | null;
  width?: number;
  height?: number;
};

export interface ComposerProps {
  text: string;
  onChange: (html: string) => void;
  onUnsupported?: (reasons: string[]) => void;
  strict?: boolean;
  onMediaBrowse?: () => void;
  selectedImages?: Image[] | null;
  onImagesInserted?: () => void;
  onContentsUnavailable?: () => void;
  onGenerate?: (prompt: string, signal: AbortSignal) => Promise<string>;
}

type Dialog =
  | "Link"
  | "Image URL"
  | "YouTube URL"
  | "Code block"
  | "LaTeX"
  | "Writing assistant";

export default function Composer(props: ComposerProps) {
  const { onMediaBrowse, selectedImages, onImagesInserted, onGenerate } = props;
  const [initial] = useState(() => normalizeLegacyHtml(props.text));
  const callbacks = useRef(props);
  callbacks.current = props;
  const [wordCount, setWordCount] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [expanded, setExpanded] = useState(false);
  const insertMenuRef = useRef<HTMLDivElement>(null);
  const [insertTop, setInsertTop] = useState(0);
  const [hasSelection, setHasSelection] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [menuElement, setMenuElement] = useState<HTMLDivElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const safe = useRef(false);

  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    content: initial.html,
    editorProps: {
      attributes: { "aria-label": "Post body", spellcheck: "true" },
    },
    onCreate: ({ editor }) => {
      setWordCount(countWords(editor.getText()));
      const roundTrip = normalizeLegacyHtml(editor.getHTML());
      const reasons = [
        ...initial.skipped.map(({ reason }) => reason),
        ...roundTrip.skipped.map(({ reason }) => reason),
      ];
      safe.current =
        !callbacks.current.strict ||
        !initial.html.trim() ||
        (!reasons.length &&
          comparableHtml(initial.html) === comparableHtml(roundTrip.html));
      if (!safe.current) {
        callbacks.current.onUnsupported?.(
          reasons.length
            ? Array.from(new Set(reasons))
            : ["Some formatting or attributes cannot be represented safely."]
        );
      }
    },
    onUpdate: ({ editor }) => {
      setWordCount(countWords(editor.getText()));
      if (safe.current) callbacks.current.onChange(editor.getHTML());
    },
  });

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const element = document.createElement("div");
    element.className = "lp-tools lp-bubble";
    element.setAttribute("aria-label", "Selection formatting");
    element.setAttribute("role", "group");
    element.addEventListener("mousedown", (event) => event.preventDefault());
    setMenuElement(element);
  }, []);
  useEffect(() => {
    if (!editor || !menuElement || dialog) return;
    const pluginKey = "letterpadFormatMenu";
    editor.registerPlugin(
      BubbleMenuPlugin({
        editor,
        element: menuElement,
        pluginKey,
        options: { strategy: "fixed", shift: { padding: 8 } },
      })
    );
    return () => {
      if (!editor.isDestroyed) editor.unregisterPlugin(pluginKey);
    };
  }, [editor, menuElement, dialog]);
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!editor || !surface) return;

    const positionInsert = () => {
      const { selection } = editor.state;
      const { $from } = selection;
      const block = $from.depth ? editor.view.nodeDOM($from.before()) : null;
      const anchor =
        block instanceof HTMLElement
          ? block
          : editor.view.dom.firstElementChild;
      setHasSelection(!selection.empty);
      if (anchor) {
        setInsertTop(
          anchor.getBoundingClientRect().top -
            surface.getBoundingClientRect().top
        );
      }
    };
    const observer = new ResizeObserver(positionInsert);
    observer.observe(surface);
    editor.on("transaction", positionInsert);
    positionInsert();
    return () => {
      observer.disconnect();
      editor.off("transaction", positionInsert);
    };
  }, [editor]);

  useEffect(() => {
    if (!selectedImages?.length || !editor || !safe.current) return;
    editor
      .chain()
      .focus()
      .insertContent(
        selectedImages.map(({ credit, ...image }) => ({
          type: "captionedImage",
          attrs: image,
          content: credit ? photoCredit(credit) : [],
        }))
      )
      .run();
    onImagesInserted?.();
  }, [editor, selectedImages, onImagesInserted]);

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !insertMenuRef.current?.contains(event.target) &&
        !(event.target instanceof Element && event.target.closest(".lp-insert"))
      ) {
        setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  if (!editor) return null;
  const openInsert = () => {
    setError("");
    setExpanded(true);
  };
  const open = (action: Dialog) => {
    setExpanded(false);
    setError("");
    setDialog(action);
  };

  const insertContents = () => {
    const { doc } = editor.state;
    const items: { pos: number; title: string; id: string }[] = [];
    const usedIds = new Set<string>();
    doc.descendants((node) => {
      if (node.attrs.id) usedIds.add(node.attrs.id);
    });
    let existing: { from: number; to: number } | undefined;
    doc.forEach((node, pos) => {
      if (node.type.name === "contents" && !existing) {
        existing = { from: pos, to: pos + node.nodeSize };
      }
      if (node.type.name !== "heading" || !node.textContent.trim()) return;
      let id = node.attrs.id;
      if (!id) {
        const base =
          node.textContent
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "section";
        id = base;
        let suffix = 2;
        while (usedIds.has(id)) id = `${base}-${suffix++}`;
        usedIds.add(id);
      }
      items.push({ pos, title: node.textContent, id });
    });
    if (!items.length) {
      setError("Add a heading before inserting a table of contents.");
      return;
    }
    const node = {
      type: "contents",
      content: [
        {
          type: "bulletList",
          content: items.map(({ title, id }) => ({
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: title,
                    marks: [{ type: "link", attrs: { href: `#${id}` } }],
                  },
                ],
              },
            ],
          })),
        },
      ],
    };
    const chain = editor
      .chain()
      .focus()
      .command(({ tr }) => {
        for (const { pos, id } of items) {
          const heading = tr.doc.nodeAt(pos);
          if (heading)
            tr.setNodeMarkup(pos, undefined, { ...heading.attrs, id });
        }
        return true;
      });
    if (existing) chain.insertContentAt(existing, node).run();
    else chain.insertContent(node).run();
    setError("");
    setExpanded(false);
  };

  const formatting = () => (
    <>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        aria-label="Bold"
      >
        <b>B</b>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        aria-label="Italic"
      >
        <i>I</i>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        aria-label="Underline"
      >
        <u>U</u>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCode().run()}
        aria-label="Inline code"
      >
        Code
      </button>
      <button type="button" onClick={() => open("Link")}>
        Link
      </button>
    </>
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !dialog) return;
    const value =
      new FormData(event.currentTarget).get("value")?.toString().trim() ?? "";
    if (!value) return;
    setError("");
    if (dialog === "Writing assistant" && onGenerate) {
      const controller = new AbortController();
      request.current = controller;
      const snapshot = editor.state.doc;
      const { from, to } = editor.state.selection;
      const selection = snapshot.textBetween(from, to, "\n");
      setPending(true);
      try {
        const response = await onGenerate(
          selection ? `${value}\n\n${selection}` : value,
          controller.signal
        );
        if (controller.signal.aborted || editor.isDestroyed) return;
        if (editor.state.doc !== snapshot)
          throw new Error("The draft changed. Run the writing action again.");
        const paragraphs = response
          .trim()
          .split(/\n+/)
          .filter(Boolean)
          .map((text) => ({
            type: "paragraph",
            content: [{ type: "text", text }],
          }));
        if (paragraphs.length)
          editor
            .chain()
            .focus()
            .insertContentAt({ from, to }, paragraphs)
            .run();
      } catch (reason) {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error
              ? reason.message
              : "The writing action failed."
          );
        return;
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    } else if (dialog === "Code block") {
      editor.chain().focus().setCodeBlock({ language: value }).run();
    } else if (dialog === "LaTeX") {
      const chain = editor.chain().focus();
      if (editor.isActive("formula"))
        chain.updateAttributes("formula", { latex: value }).run();
      else
        chain.insertContent({ type: "formula", attrs: { latex: value } }).run();
    } else {
      let url: URL;
      try {
        url = new URL(value);
        if (!["https:", "http:"].includes(url.protocol)) throw new Error();
      } catch {
        setError("Enter a valid HTTP or HTTPS URL.");
        return;
      }
      if (dialog === "Link") {
        if (editor.state.selection.empty) {
          editor
            .chain()
            .focus()
            .insertContent({
              type: "text",
              text: url.href,
              marks: [{ type: "link", attrs: { href: url.href } }],
            })
            .run();
        } else
          editor
            .chain()
            .focus()
            .extendMarkRange("link")
            .setLink({ href: url.href })
            .run();
      }
      if (dialog === "Image URL") {
        const data = new FormData(event.currentTarget);
        const caption = data.get("caption")?.toString().trim();
        editor
          .chain()
          .focus()
          .insertContent({
            type: "captionedImage",
            attrs: {
              src: url.href,
              alt: data.get("alt")?.toString().trim() || null,
            },
            content: caption ? [{ type: "text", text: caption }] : [],
          })
          .run();
      }
      if (
        dialog === "YouTube URL" &&
        !editor.chain().focus().setYoutubeVideo({ src: url.href }).run()
      ) {
        setError("Enter a supported YouTube video URL.");
        return;
      }
    }
    setDialog(null);
  }

  const commands = [
    {
      group: "Text",
      title: "Heading",
      symbol: "H",
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      group: "Media",
      title: onMediaBrowse ? "Image" : "Image by URL",
      symbol: "▧",
      run: () => (onMediaBrowse ? onMediaBrowse() : open("Image URL")),
    },
    {
      group: "Text",
      title: "Bulleted list",
      symbol: "≡",
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      group: "Text",
      title: "Numbered list",
      symbol: "1.",
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      group: "Text",
      title: "Quote",
      symbol: "❝",
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      group: "Text",
      title: "Divider",
      symbol: "—",
      run: () => editor.chain().focus().setHorizontalRule().run(),
    },
    {
      group: "Media",
      title: "YouTube",
      symbol: "▷",
      run: () => open("YouTube URL"),
    },
    {
      group: "Advanced",
      title: "Code block",
      symbol: "</>",
      run: () => open("Code block"),
    },
    {
      group: "Advanced",
      title: "LaTeX formula",
      symbol: "∑",
      run: () => open("LaTeX"),
    },
    {
      group: "Advanced",
      title: "Contents",
      symbol: "☷",
      run: () =>
        props.onContentsUnavailable
          ? props.onContentsUnavailable()
          : insertContents(),
    },
    ...(onGenerate
      ? [
          {
            group: "Advanced",
            title: "Writing assistant",
            symbol: "✦",
            run: () => open("Writing assistant"),
          },
        ]
      : []),
  ];
  const runCommand = (command: (typeof commands)[number]) => {
    setExpanded(false);
    command.run();
  };

  return (
    <section
      className="lp-composer"
      id="main-editor"
      onKeyDown={(event) => {
        if (
          !event.nativeEvent.isComposing &&
          event.key === "/" &&
          event.target instanceof HTMLElement &&
          event.target.closest(".tiptap") &&
          editor.state.selection.empty &&
          editor.state.selection.$from.parent.type.name === "paragraph" &&
          editor.state.selection.$from.parent.content.size === 0
        ) {
          event.preventDefault();
          openInsert();
        }
      }}
    >
      {dialog && (
        <form className="lp-dialog" onSubmit={submit}>
          <label>
            {dialog === "Code block" ? "Language" : dialog}
            {dialog === "Code block" ? (
              <select
                autoFocus
                name="value"
                aria-label="Code block language"
                defaultValue="plaintext"
              >
                {codeBlockLanguages.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                autoFocus
                name="value"
                required
                defaultValue={
                  dialog === "LaTeX"
                    ? editor.getAttributes("formula").latex
                    : dialog === "Link"
                      ? editor.getAttributes("link").href
                      : undefined
                }
              />
            )}
          </label>
          {dialog === "Image URL" && (
            <>
              <label>
                Alt text
                <input name="alt" />
              </label>
              <label>
                Caption
                <input name="caption" />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div>
            <button type="submit" disabled={pending}>
              {pending ? "Generating…" : "Apply"}
            </button>
            {dialog === "Link" && editor.isActive("link") && (
              <button
                type="button"
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .extendMarkRange("link")
                    .unsetLink()
                    .run();
                  setDialog(null);
                }}
              >
                Remove link
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                request.current?.abort();
                setPending(false);
                setDialog(null);
                editor.commands.focus();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {menuElement && createPortal(formatting(), menuElement)}
      <div className="lp-surface" ref={surfaceRef}>
        {(!hasSelection || expanded) && !dialog && (
          <button
            type="button"
            className="lp-insert"
            aria-label="Insert block"
            aria-controls={expanded ? "lp-insert-menu" : undefined}
            aria-expanded={expanded}
            style={{ top: insertTop }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (expanded) {
                setExpanded(false);
                editor.commands.focus();
              } else {
                openInsert();
              }
            }}
          >
            <span aria-hidden="true" />
          </button>
        )}
        {expanded && (
          <div
            className="lp-menu"
            id="lp-insert-menu"
            ref={insertMenuRef}
            style={{ top: insertTop + 36 }}
            role="group"
            aria-label="Insert content"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setExpanded(false);
                editor.commands.focus();
                return;
              }

              const steps: Record<string, number> = {
                ArrowDown: 2,
                ArrowUp: -2,
                ArrowRight: 1,
                ArrowLeft: -1,
              };
              const step = steps[event.key];
              if (!step || !(event.target instanceof HTMLButtonElement)) return;
              event.preventDefault();

              const buttons = Array.from(
                event.currentTarget.querySelectorAll("button")
              );
              const index = buttons.indexOf(event.target);
              buttons[index + step]?.focus();
            }}
          >
            {commands.map((command, index) => (
              <button
                key={command.title}
                autoFocus={index === 0}
                type="button"
                className="lp-command"
                data-group={command.group}
                onClick={() => runCommand(command)}
              >
                <span className="lp-command-icon" aria-hidden="true">
                  {command.symbol}
                </span>
                {command.title}
              </button>
            ))}
          </div>
        )}
        {error && !dialog && <p role="status">{error}</p>}
        <EditorContent editor={editor} />
      </div>
      <div className="lp-stats">
        {wordCount} {wordCount === 1 ? "word" : "words"} ·{" "}
        {Math.ceil(wordCount / 200)} min read
      </div>
    </section>
  );
}

function countWords(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function photoCredit(html: string): JSONContent[] {
  const template = document.createElement("template");
  template.innerHTML = html;
  const content: JSONContent[] = [];

  for (const node of Array.from(template.content.childNodes)) {
    const text = node.textContent;
    if (!text) continue;
    const href =
      node instanceof HTMLAnchorElement ? node.getAttribute("href") : null;
    const url =
      href && /^https:\/\/unsplash\.com\//i.test(href) ? new URL(href) : null;

    if (url?.protocol === "https:" && url.hostname === "unsplash.com") {
      content.push({
        type: "text",
        text,
        marks: [{ type: "link", attrs: { href: url.href } }],
      });
    } else {
      content.push({ type: "text", text });
    }
  }

  return content;
}
