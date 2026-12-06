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
const {
  normalizeLegacyHtml,
} = require("../src/app/(protected)/post/[postId]/_feature/components/tiptap/legacy-html-compatibility.cjs");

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
      "Usage: node scripts/normalize-legacy-image-html.cjs [--write] <post.html>..."
    );
    console.log(
      "Prints a dry-run report by default. --write updates the specified HTML files."
    );
    if (!values.help) process.exitCode = 1;
    return;
  }

  for (const file of positionals) {
    try {
      const original = readFileSync(file, "utf8");
      const result = normalizeLegacyHtml(original);
      const changed = result.html !== original;
      if (values.write && changed) writeAtomically(file, result.html);
      console.log(
        `${file}: ${changed ? (values.write ? "normalized" : "would normalize") : "unchanged"}, ${result.converted} image wrapper conversions, ${result.skipped.length} unsupported features`
      );
      for (const { line, reason } of result.skipped)
        console.log(`  Line ${line}: ${reason}`);
    } catch {
      console.error(`${file}: could not read or normalize file`);
      process.exitCode = 1;
    }
  }
}

module.exports = {
  normalizeLegacyHtml,
  normalizeLegacyImageHtml: normalizeLegacyHtml,
};
if (require.main === module) main();
