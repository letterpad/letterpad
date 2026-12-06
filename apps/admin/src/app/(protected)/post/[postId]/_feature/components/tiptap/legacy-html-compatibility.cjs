const { parseFragment } = require("parse5");

const imageAttributes = new Set([
  "src",
  "alt",
  "title",
  "width",
  "height",
  "loading",
  "srcset",
  "sizes",
]);
const editorAttributes = new Set([
  "data-mce-src",
  "data-mce-style",
  "data-mce-selected",
  "data-mce-id",
]);
const commonTags = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "strike",
  "code",
  "span",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "br",
  "hr",
  "a",
  "img",
  "div",
  "figure",
  "figcaption",
  "nav",
  "iframe",
]);
const prismTokenNames = new Set([
  "token",
  "atrule",
  "attr-name",
  "attr-value",
  "boolean",
  "builtin",
  "cdata",
  "char",
  "class-name",
  "comment",
  "constant",
  "deleted",
  "doctype",
  "entity",
  "function",
  "important",
  "inserted",
  "keyword",
  "namespace",
  "number",
  "operator",
  "prolog",
  "property",
  "punctuation",
  "regex",
  "selector",
  "string",
  "symbol",
  "tag",
  "url",
  "variable",
]);
const youtubeDefaultAttributes = new Map([
  ["autoplay", "false"],
  ["disablekbcontrols", "false"],
  ["enableiframeapi", "false"],
  ["endtime", "0"],
  ["ivloadpolicy", "0"],
  ["loop", "false"],
  ["modestbranding", "false"],
  ["origin", ""],
  ["playlist", ""],
  ["rel", "1"],
  ["start", "0"],
]);

function attribute(node, name) {
  return node.attrs.find((attr) => attr.name === name)?.value;
}

function escapeAttributeValue(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function significantChildren(node) {
  return node.childNodes.filter(
    (child) => child.nodeName !== "#text" || /[^\t\n\f\r ]/.test(child.value)
  );
}

function containsImage(node) {
  return (
    node.tagName === "img" ||
    node.tagName === "picture" ||
    node.childNodes?.some(containsImage)
  );
}

function supportsImage(image) {
  return (
    Boolean(attribute(image, "src")?.trim()) &&
    image.attrs.every(
      ({ name, namespace }) =>
        !namespace && (imageAttributes.has(name) || editorAttributes.has(name))
    )
  );
}

/**
 * Normalize only known TinyMCE image wrappers and editor-only attributes.
 * All other markup is left byte-for-byte unchanged and reported for the
 * editor's strict Tiptap round-trip check.
 */
function normalizeLegacyHtml(html) {
  const root = parseFragment(html, { sourceCodeLocationInfo: true });
  const edits = [];
  const skipped = [];
  let converted = 0;

  const replace = (startOffset, endOffset, replacement = "") => {
    if (html.slice(startOffset, endOffset) !== replacement) {
      edits.push({ startOffset, endOffset, replacement });
    }
  };

  function skip(node, reason) {
    skipped.push({
      line: node.sourceCodeLocation?.startLine ?? 1,
      reason,
    });
  }

  function stripAttributes(node, names) {
    for (const { name } of node.attrs) {
      if (!names.has(name)) continue;
      const location = node.sourceCodeLocation?.attrs?.[name];
      if (!location) continue;
      let start = location.startOffset;
      while (/[\t\n\f\r ]/.test(html[start - 1] ?? "")) start -= 1;
      replace(start, location.endOffset);
    }
  }

  function visit(node) {
    const { tagName, sourceCodeLocation: location } = node;
    if (!tagName || !location) {
      for (const child of node.childNodes ?? []) visit(child);
      return;
    }

    if (attribute(node, "data-mce-bogus") === "all") {
      const emptyPlaceholder =
        node.attrs.length === 1 && significantChildren(node).length === 0;
      if (emptyPlaceholder && location.endTag) {
        replace(location.startOffset, location.endOffset);
      } else {
        skip(node, "TinyMCE placeholder contains attributes or content");
      }
      return;
    }
    if (attribute(node, "data-mce-bogus") !== undefined) {
      skip(node, "Unknown TinyMCE placeholder markup");
      return;
    }

    stripAttributes(node, editorAttributes);

    if (tagName === "picture") {
      skip(
        node,
        "Responsive picture sources are not represented by this editor"
      );
      return;
    }

    if (tagName === "figure") {
      const children = significantChildren(node);
      const [image, caption, extra] = children;
      if (containsImage(node)) {
        if (
          image?.tagName !== "img" ||
          caption?.tagName !== "figcaption" ||
          extra ||
          !location.endTag ||
          !caption.sourceCodeLocation?.endTag ||
          !supportsImage(image) ||
          node.attrs.some(
            ({ name, value }) =>
              !(name === "class" && value.trim() === "image") &&
              !(name === "contenteditable" && value === "false")
          ) ||
          caption.attrs.some(
            ({ name, value }) =>
              !(name === "contenteditable" && value === "true")
          )
        ) {
          skip(node, "Captioned image has custom layout or attributes");
          return;
        }

        const before = edits.length;
        stripAttributes(node, new Set(["contenteditable"]));
        stripAttributes(caption, new Set(["contenteditable"]));
        stripAttributes(image, editorAttributes);
        replace(
          location.startTag.endOffset,
          image.sourceCodeLocation.startOffset
        );
        replace(
          image.sourceCodeLocation.endOffset,
          caption.sourceCodeLocation.startOffset
        );
        replace(
          caption.sourceCodeLocation.endOffset,
          location.endTag.startOffset
        );
        for (const child of caption.childNodes ?? []) visit(child);
        if (edits.length !== before) converted += 1;
        return;
      }
    }

    if (tagName === "img") {
      const parent = node.parentNode;
      const wrapper =
        parent.tagName === "p" &&
        parent.parentNode === root &&
        parent.attrs.length === 0 &&
        significantChildren(parent).length === 1 &&
        parent.sourceCodeLocation?.endTag
          ? parent.sourceCodeLocation
          : null;
      const insideAnchor = parent.tagName === "a";
      if (
        !supportsImage(node) ||
        (parent !== root &&
          !wrapper &&
          !insideAnchor &&
          parent.tagName !== "figure")
      ) {
        skip(node, "Image has unsupported placement, source, or attributes");
        return;
      }
      const before = edits.length;
      if (wrapper) {
        replace(wrapper.startOffset, location.startOffset);
        replace(location.endOffset, wrapper.endOffset);
      }
      if (edits.length !== before) converted += 1;
      return;
    }

    if (!commonTags.has(tagName)) {
      skip(node, `Element <${tagName}> is not supported`);
      return;
    }
    if (tagName === "pre" || tagName === "code") {
      const className = attribute(node, "class");
      const languageClass = /^(?:language-[a-z0-9_+-]+|lang-[a-z0-9_+-]+)$/i;
      if (
        node.attrs.some(
          ({ name, value }) =>
            name !== "class" || (value && !languageClass.test(value.trim()))
        )
      ) {
        skip(node, "Code block has custom attributes");
        return;
      }
      if (className && !languageClass.test(className.trim())) {
        skip(node, "Code block uses an unsupported language class");
        return;
      }
      if (tagName === "pre" && className) {
        const code = significantChildren(node).find(
          (child) => child.tagName === "code"
        );
        if (!code || !code.sourceCodeLocation?.startTag) {
          skip(node, "Code block language is on an unsupported element");
          return;
        }
        const parentLanguage = className
          .trim()
          .replace(/^(?:language-|lang-)/i, "");
        const childClass = attribute(code, "class");
        stripAttributes(node, new Set(["class"]));
        const canonical = `language-${parentLanguage}`;
        if (childClass) {
          const attrLocation = code.sourceCodeLocation.attrs.class;
          replace(
            attrLocation.startOffset,
            attrLocation.endOffset,
            `class="${canonical}"`
          );
        } else {
          replace(
            code.sourceCodeLocation.startTag.endOffset - 1,
            code.sourceCodeLocation.startTag.endOffset - 1,
            ` class="${canonical}"`
          );
        }
        // The parent language is authoritative even when the child has a
        // conflicting class left by TinyMCE's legacy configuration.
      } else if (
        tagName === "code" &&
        /^lang-/i.test(className ?? "") &&
        !(
          node.parentNode?.tagName === "pre" &&
          attribute(node.parentNode, "class")
        )
      ) {
        const attrLocation = location.attrs.class;
        replace(
          attrLocation.startOffset,
          attrLocation.endOffset,
          `class="language-${className.trim().slice(5)}"`
        );
      }
    } else if (tagName === "span") {
      const tokenClasses = (attribute(node, "class") ?? "")
        .split(/\s+/)
        .filter(Boolean);
      let ancestor = node.parentNode;
      while (
        ancestor &&
        ancestor.tagName !== "pre" &&
        ancestor.tagName !== "code"
      ) {
        ancestor = ancestor.parentNode;
      }
      if (
        ancestor?.tagName !== "code" ||
        !tokenClasses.length ||
        tokenClasses[0] !== "token" ||
        tokenClasses.some((token) => !prismTokenNames.has(token)) ||
        node.attrs.some(({ name }) => name !== "class") ||
        !location.endTag
      ) {
        skip(
          node,
          "Only standard Prism token spans in code blocks are supported"
        );
        return;
      }
      replace(location.startTag.startOffset, location.startTag.endOffset);
      replace(location.endTag.startOffset, location.endTag.endOffset);
    } else if (tagName === "a") {
      if (
        node.attrs.some(
          ({ name }) => !["href", "title", "target", "rel"].includes(name)
        )
      ) {
        skip(node, "Link has custom attributes");
        return;
      }
    } else if (
      tagName === "h1" ||
      tagName === "h2" ||
      tagName === "h3" ||
      tagName === "h4" ||
      tagName === "h5" ||
      tagName === "h6"
    ) {
      if (node.attrs.some(({ name }) => name !== "id")) {
        skip(node, "Heading has custom attributes");
        return;
      }
    } else if (tagName === "ol") {
      if (node.attrs.some(({ name }) => name !== "start")) {
        skip(node, "Ordered list has custom attributes");
        return;
      }
    } else if (tagName === "nav") {
      if (
        node.attrs.some(
          ({ name, value }) =>
            !(
              (name === "data-letterpad-contents" && value === "") ||
              (name === "aria-label" && value === "Table of contents")
            )
        )
      ) {
        skip(node, "Table of contents has custom attributes");
        return;
      }
    } else if (
      tagName === "p" &&
      attribute(node, "class") === "letterpad-katex"
    ) {
      if (
        node.attrs.some(({ name }) => !["class", "data-latex"].includes(name))
      ) {
        skip(node, "Formula has custom attributes");
        return;
      }
    } else if (
      tagName === "div" &&
      attribute(node, "data-youtube-video") !== undefined
    ) {
      if (
        node.attrs.length !== 1 ||
        significantChildren(node).length !== 1 ||
        significantChildren(node)[0].tagName !== "iframe"
      ) {
        skip(node, "YouTube embed has unsupported wrapper content");
        return;
      }
    } else if (tagName === "iframe") {
      const youtubeDefaults = [
        ...youtubeDefaultAttributes.keys(),
        "frameborder",
      ];
      if (
        !/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\//i.test(
          attribute(node, "src") ?? ""
        ) ||
        node.attrs.some(
          ({ name }) =>
            ![
              "src",
              "width",
              "height",
              "allowfullscreen",
              ...youtubeDefaults,
            ].includes(name)
        )
      ) {
        skip(node, "Embed is not a supported YouTube video");
        return;
      }
      const src = attribute(node, "src") ?? "";
      const hashOffset = src.indexOf("#");
      const urlWithoutHash = hashOffset < 0 ? src : src.slice(0, hashOffset);
      const hash = hashOffset < 0 ? "" : src.slice(hashOffset);
      const queryOffset = urlWithoutHash.indexOf("?");
      const baseUrl =
        queryOffset < 0 ? urlWithoutHash : urlWithoutHash.slice(0, queryOffset);
      const query =
        queryOffset < 0 ? "" : urlWithoutHash.slice(queryOffset + 1);
      const queryParts = query.split("&").filter(Boolean);
      const startParameter = queryParts
        .find((part) => /^start=\d+$/.test(part))
        ?.slice("start=".length);
      if (
        queryParts.some((part) => part !== "rel=1" && !/^start=\d+$/.test(part))
      ) {
        skip(
          node,
          "YouTube URL has query parameters not represented by this editor"
        );
        return;
      }
      const remainingQuery = query
        .split("&")
        .filter((part) => part !== "rel=1")
        .join("&");
      const canonicalSrc = `${baseUrl}${remainingQuery ? `?${remainingQuery}` : ""}${hash}`;
      if (canonicalSrc !== src) {
        const attrLocation = location.attrs.src;
        replace(
          attrLocation.startOffset,
          attrLocation.endOffset,
          `src="${escapeAttributeValue(canonicalSrc)}"`
        );
      }
      for (const { name, value } of node.attrs) {
        const expected = youtubeDefaultAttributes.get(name);
        if (expected !== undefined && value === expected)
          stripAttributes(node, new Set([name]));
        if (name === "start" && value === startParameter)
          stripAttributes(node, new Set([name]));
        if (name === "frameborder" && value === "0")
          stripAttributes(node, new Set([name]));
        if (name === "allowfullscreen" && value !== "true") {
          const attrLocation = location.attrs[name];
          replace(
            attrLocation.startOffset,
            attrLocation.endOffset,
            'allowfullscreen="true"'
          );
        }
      }
      if (!location.attrs.allowfullscreen) {
        replace(
          location.startTag.endOffset - 1,
          location.startTag.endOffset - 1,
          ' allowfullscreen="true"'
        );
      }
    } else if (node.attrs.length) {
      skip(node, `<${tagName}> has custom attributes`);
      return;
    }

    for (const child of node.childNodes ?? []) visit(child);
  }

  visit(root);
  let normalized = html;
  for (const { startOffset, endOffset, replacement } of edits.sort(
    (a, b) => b.startOffset - a.startOffset
  )) {
    normalized =
      normalized.slice(0, startOffset) +
      replacement +
      normalized.slice(endOffset);
  }
  const uniqueSkipped = Array.from(
    new Map(
      skipped.map((item) => [`${item.line}:${item.reason}`, item])
    ).values()
  );
  return { html: normalized, converted, skipped: uniqueSkipped };
}

module.exports = { normalizeLegacyHtml };
