#!/usr/bin/env node

const { readFileSync } = require("node:fs");
const { parseArgs } = require("node:util");
const {
  normalizeLegacyHtml,
} = require("../src/app/(protected)/post/[postId]/_feature/components/tiptap/legacy-html-compatibility.cjs");

function auditPosts(posts) {
  const candidates = [];
  const unsupported = [];
  posts.forEach((post, index) => {
    for (const field of ["html_draft", "html"]) {
      if (typeof post?.[field] !== "string") continue;
      const result = normalizeLegacyHtml(post[field]);
      const item = {
        id: typeof post.id === "string" ? post.id : `record-${index + 1}`,
        field,
      };
      if (result.skipped.length) {
        unsupported.push({
          ...item,
          reasons: Array.from(
            new Set(result.skipped.map(({ reason }) => reason))
          ),
        });
      } else {
        candidates.push(item);
      }
    }
  });
  return {
    schemaVerification:
      "not-performed; candidates require a real Tiptap round trip",
    posts: posts.length,
    candidateFields: candidates.length,
    unsupportedFields: unsupported.length,
    candidates,
    unsupported,
  };
}

function main() {
  const { values, positionals } = parseArgs({
    options: { help: { type: "boolean" } },
    allowPositionals: true,
  });
  if (values.help || positionals.length !== 1) {
    console.log("Usage: node scripts/audit-legacy-post-json.cjs <export.json>");
    console.log(
      "Read-only classifier for exported posts with html_draft and html fields; never prints article bodies."
    );
    if (!values.help) process.exitCode = 1;
    return;
  }
  try {
    const parsed = JSON.parse(readFileSync(positionals[0], "utf8"));
    const posts = Array.isArray(parsed) ? parsed : parsed.posts;
    if (!Array.isArray(posts))
      throw new Error("Expected a JSON array or an object with a posts array");
    console.log(JSON.stringify(auditPosts(posts), null, 2));
  } catch {
    console.error("Could not read a valid exported-post JSON file");
    process.exitCode = 1;
  }
}

module.exports = { auditPosts };
if (require.main === module) main();
