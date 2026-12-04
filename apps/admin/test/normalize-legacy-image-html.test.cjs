const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { test } = require("node:test");
const {
  normalizeLegacyImageHtml,
} = require("../scripts/normalize-legacy-image-html.cjs");

test("converts a TinyMCE figure without changing credit, URLs, or adjacent HTML", () => {
  const img =
    '<img src="https://images.unsplash.com/photo-example?ixid=abc&amp;w=960" alt="Trees" width="960" height="640" loading="lazy" srcset="https://images.unsplash.com/photo-example?ixid=abc&amp;w=480 480w" sizes="100vw">';
  const credit =
    'Photo by <a href="https://unsplash.com/@example">Example</a> on <a href="https://unsplash.com/">Unsplash</a>';
  const before = "<p data-label='unchanged'>&#38; text</p>\n";
  const input = `${before}<figure class="image" contenteditable="false">\n  ${img.replace(">", ' data-mce-selected="1">')}\n  <figcaption contenteditable="true">${credit}</figcaption>\n</figure>`;
  const expected = `${before}<figure class="image">${img}<figcaption>${credit}</figcaption></figure>`;

  assert.deepEqual(normalizeLegacyImageHtml(input), {
    html: expected,
    converted: 1,
    skipped: [],
  });
  assert.deepEqual(normalizeLegacyImageHtml(expected), {
    html: expected,
    converted: 0,
    skipped: [],
  });
});

test("unwraps an image-only paragraph and leaves complex images intact", () => {
  const custom = [
    '<p><a href="/detail"><img src="/linked"></a></p>',
    '<p>Inline <img src="/inline"> image</p>',
    '<picture><source srcset="/large"><img src="/small"></picture>',
    '<figure class="image custom"><img src="/figure"><figcaption>Credit</figcaption></figure>',
    '<figure><div><img src="/nested"></div><figcaption>Credit</figcaption></figure>',
    '<img src="/styled" style="border: 1px solid red">',
  ].join("\n");
  const result = normalizeLegacyImageHtml(
    `<p> <img src="/standalone"> </p>\n${custom}`,
  );
  assert.equal(result.html, `<img src="/standalone">\n${custom}`);
  assert.equal(result.converted, 1);
  assert.deepEqual(
    result.skipped.map(({ line }) => line),
    [2, 3, 4, 5, 6, 7],
  );
});

test("CLI reports changes by default and writes only when requested", () => {
  const directory = mkdtempSync(join(tmpdir(), "letterpad-images-"));
  const file = join(directory, "post.html");
  const command = require.resolve("../scripts/normalize-legacy-image-html.cjs");
  const html = '<p><img src="/photo.jpg" alt="Photo"></p>';
  try {
    writeFileSync(file, html);
    assert.match(
      execFileSync(process.execPath, [command, file], { encoding: "utf8" }),
      /1 convertible/,
    );
    assert.equal(readFileSync(file, "utf8"), html);
    assert.match(
      execFileSync(process.execPath, [command, "--write", file], {
        encoding: "utf8",
      }),
      /1 converted/,
    );
    assert.equal(
      readFileSync(file, "utf8"),
      '<img src="/photo.jpg" alt="Photo">',
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
