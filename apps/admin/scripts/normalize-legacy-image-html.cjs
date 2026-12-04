#!/usr/bin/env node

const {
  readFileSync,
  writeFileSync,
  lstatSync,
  mkdtempSync,
  renameSync,
  rmSync,
} = require("node:fs");
const { dirname, join } = require("node:path");
const { parseArgs } = require("node:util");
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
]);

function attribute(node, name) {
  return node.attrs.find((attr) => attr.name === name)?.value;
}

function significantChildren(node) {
  return node.childNodes.filter(
    (child) => child.nodeName !== "#text" || /[^\t\n\f\r ]/.test(child.value),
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
        !namespace && (imageAttributes.has(name) || editorAttributes.has(name)),
    )
  );
}

function normalizeLegacyImageHtml(html) {
  const root = parseFragment(html, { sourceCodeLocationInfo: true });
  const edits = [];
  const skipped = [];
  let converted = 0;

  const replace = (startOffset, endOffset, replacement = "") => {
    if (html.slice(startOffset, endOffset) !== replacement) {
      edits.push({ startOffset, endOffset, replacement });
    }
  };

  function stripAttributes(node, names) {
    for (const { name } of node.attrs) {
      if (!names.has(name)) continue;
      const location = node.sourceCodeLocation.attrs[name];
      // Include only the whitespace separating this attribute from its predecessor.
      let start = location.startOffset;
      while (/[\t\n\f\r ]/.test(html[start - 1] ?? "")) start -= 1;
      replace(start, location.endOffset);
    }
  }

  function skip(node, reason) {
    skipped.push({ line: node.sourceCodeLocation.startLine, reason });
  }

  function visit(node) {
    const { tagName, sourceCodeLocation: location } = node;
    if (tagName === "figure" && location) {
      const [image, caption, extra] = significantChildren(node);
      if (!containsImage(node)) return;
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
            !(name === "contenteditable" && value === "false"),
        ) ||
        caption.attrs.some(
          ({ name, value }) =>
            !(name === "contenteditable" && value === "true"),
        )
      ) {
        skip(node, "Figure has custom markup or attributes");
        return;
      }

      const before = edits.length;
      stripAttributes(node, new Set(["contenteditable"]));
      stripAttributes(caption, new Set(["contenteditable"]));
      stripAttributes(image, editorAttributes);
      replace(
        location.startTag.endOffset,
        image.sourceCodeLocation.startOffset,
      );
      replace(
        image.sourceCodeLocation.endOffset,
        caption.sourceCodeLocation.startOffset,
      );
      replace(
        caption.sourceCodeLocation.endOffset,
        location.endTag.startOffset,
      );
      if (edits.length !== before) converted += 1;
      return;
    }

    if (tagName === "picture" && location) {
      skip(node, "Picture has its own responsive sources");
      return;
    }

    if (tagName === "img" && location) {
      const parent = node.parentNode;
      const wrapper =
        parent.tagName === "p" &&
        parent.parentNode === root &&
        parent.attrs.length === 0 &&
        significantChildren(parent).length === 1 &&
        parent.sourceCodeLocation?.endTag
          ? parent.sourceCodeLocation
          : null;
      if (!supportsImage(node) || (parent !== root && !wrapper)) {
        skip(node, "Image is linked, inline, nested, or has custom attributes");
        return;
      }

      const before = edits.length;
      stripAttributes(node, editorAttributes);
      if (wrapper) {
        replace(wrapper.startOffset, location.startOffset);
        replace(location.endOffset, wrapper.endOffset);
      }
      if (edits.length !== before) converted += 1;
      return;
    }

    for (const child of node.childNodes ?? []) visit(child);
  }

  visit(root);
  let normalized = html;
  for (const { startOffset, endOffset, replacement } of edits.sort(
    (a, b) => b.startOffset - a.startOffset,
  )) {
    normalized =
      normalized.slice(0, startOffset) +
      replacement +
      normalized.slice(endOffset);
  }
  return { html: normalized, converted, skipped };
}

function writeAtomically(file, html) {
  const original = lstatSync(file);
  if (!original.isFile()) throw new Error("Expected a regular file");
  const directory = mkdtempSync(join(dirname(file), ".letterpad-images-"));
  const temporary = join(directory, "output.html");
  try {
    writeFileSync(temporary, html, { mode: original.mode & 0o777 });
    renameSync(temporary, file);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function main() {
  const { values, positionals } = parseArgs({
    options: { write: { type: "boolean" }, help: { type: "boolean" } },
    allowPositionals: true,
  });
  if (values.help || positionals.length === 0) {
    console.log(
      "Usage: node scripts/normalize-legacy-image-html.cjs [--write] <post.html>...",
    );
    console.log(
      "Prints a dry-run report by default. --write updates the specified HTML files.",
    );
    if (!values.help) process.exitCode = 1;
    return;
  }

  for (const file of positionals) {
    try {
      const result = normalizeLegacyImageHtml(readFileSync(file, "utf8"));
      if (values.write && result.converted) writeAtomically(file, result.html);
      console.log(
        `${file}: ${result.converted} ${values.write ? "converted" : "convertible"}, ${result.skipped.length} skipped`,
      );
      for (const { line, reason } of result.skipped)
        console.log(`  Line ${line}: ${reason}`);
    } catch (error) {
      console.error(`${file}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

module.exports = { normalizeLegacyImageHtml };
if (require.main === module) main();
