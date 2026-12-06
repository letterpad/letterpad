const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { test } = require("node:test");
const {
  normalizeLegacyImageHtml,
} = require("../scripts/normalize-legacy-image-html.cjs");
const { auditPosts } = require("../scripts/audit-legacy-post-json.cjs");
const { parseFragment, serialize } = require("parse5");
const {
  renderEmptyLatexNodes,
} = require("../src/graphql/resolvers/mapper/formula-html.cjs");

test("converts a TinyMCE figure and preserves its credit, URLs, and adjacent HTML", () => {
  const img =
    '<img src="https://images.unsplash.com/photo-example?ixid=abc&amp;w=960" alt="Trees" width="960" height="640" loading="lazy" srcset="https://images.unsplash.com/photo-example?ixid=abc&amp;w=480 480w" sizes="100vw">';
  const credit =
    'Photo by <a href="https://unsplash.com/@example">Example</a> on <a href="https://unsplash.com/">Unsplash</a>';
  const before = "<p>&#38; text</p>\n";
  const input = `${before}<figure class="image" contenteditable="false">\n  ${img.replace(">", ' data-mce-selected="1">')}\n  <figcaption contenteditable="true">${credit}</figcaption>\n</figure>`;
  const expected = `${before}<figure class="image">${img}<figcaption>${credit}</figcaption></figure>`;

  const result = normalizeLegacyImageHtml(input);
  assert.equal(result.html, expected);
  assert.equal(result.converted, 1);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(normalizeLegacyImageHtml(expected), {
    html: expected,
    converted: 0,
    skipped: [],
  });
});

test("unwraps plain image-only paragraphs and classifies unsupported image layouts", () => {
  const custom = [
    '<p><a href="/detail"><img src="/linked"></a></p>',
    '<p>Inline <img src="/inline"> image</p>',
    '<picture><source srcset="/large"><img src="/small"></picture>',
    '<figure class="image custom"><img src="/figure"><figcaption>Credit</figcaption></figure>',
    '<figure><div><img src="/nested"></div><figcaption>Credit</figcaption></figure>',
    '<img src="/styled" style="border: 1px solid red">',
  ].join("\n");
  const result = normalizeLegacyImageHtml(
    `<p> <img src="/standalone"> </p>\n${custom}`
  );
  assert.equal(result.html, `<img src="/standalone">\n${custom}`);
  assert.equal(result.converted, 1);
  assert.deepEqual(
    result.skipped.map(({ line, reason }) => [line, reason]),
    [
      [3, "Image has unsupported placement, source, or attributes"],
      [4, "Responsive picture sources are not represented by this editor"],
      [5, "Captioned image has custom layout or attributes"],
      [6, "Captioned image has custom layout or attributes"],
      [7, "Image has unsupported placement, source, or attributes"],
    ]
  );
});

test("accepts standard formatting, nested lists, links, heading anchors, and Prism code", () => {
  const html = [
    '<h2 id="intro"><strong>Bold</strong> <em>italic</em> <u>underlined</u> <s>struck</s></h2>',
    '<blockquote><p><a href="https://example.com" title="Source">quoted</a></p></blockquote>',
    '<ol start="3"><li><p>First</p><ul><li><p>Nested</p></li></ul></li></ol><hr>',
    '<pre><code class="language-javascript"><span class="token keyword">const</span> answer = <span class="token number">42</span>;\n</code></pre>',
  ].join("");
  const result = normalizeLegacyImageHtml(html);
  assert.equal(
    result.html,
    html.replace(/<span class="token [^"]+">|<\/span>/g, "")
  );
  assert.deepEqual(result.skipped, []);
});

test("leaves code whitespace untouched and rejects unknown spans or custom attributes", () => {
  const html =
    '<pre><code class="language-python">  one\n\t<span style="color:red"> two </span>\n</code></pre>';
  const result = normalizeLegacyImageHtml(html);
  assert.equal(result.html, html);
  assert.deepEqual(result.skipped, [
    {
      line: 2,
      reason: "Only standard Prism token spans in code blocks are supported",
    },
  ]);
});

test("uses the pre language over TinyMCE's stale code language without changing code text", () => {
  const html =
    '<pre class="language-python"><code class="lang-javascript">\t exact  \n\n</code></pre>';
  const result = normalizeLegacyImageHtml(html);
  assert.equal(
    result.html,
    '<pre><code class="language-python">\t exact  \n\n</code></pre>'
  );
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(normalizeLegacyImageHtml(result.html), {
    html: result.html,
    converted: 0,
    skipped: [],
  });
});

test("preserves an entity-quoted YouTube URL with unsupported query parameters intact", () => {
  const html =
    '<div data-youtube-video><iframe src="https://www.youtube.com/embed/id?quoted=&quot;safe&quot;&amp;rel=1" width="640" height="360"></iframe></div>';
  const result = normalizeLegacyImageHtml(html);
  assert.equal(result.html, html);
  assert.match(result.skipped[0].reason, /query parameters/);
});

test("removes only the default rel parameter and preserves remaining query and hash bytes", () => {
  const html =
    '<div data-youtube-video><iframe src="https://www.youtube.com/embed/id?start=30&amp;rel=1#part?x#again" width="640" height="360"></iframe></div>';
  const result = normalizeLegacyImageHtml(html);
  assert.equal(
    result.html,
    '<div data-youtube-video><iframe src="https://www.youtube.com/embed/id?start=30#part?x#again" width="640" height="360" allowfullscreen="true"></iframe></div>'
  );
  assert.deepEqual(result.skipped, []);
});

test("public mapper renders empty formula nodes and preserves nonempty legacy formula markup", () => {
  const empty = parseFragment(
    '<p class="letterpad-katex" data-latex="x^2 + y^2 = z^2"></p>'
  );
  const rendered = serialize(renderEmptyLatexNodes(empty));
  assert.match(rendered, /class="letterpad-katex"/);
  assert.match(rendered, /class="katex"/);
  assert.match(rendered, /class="katex-html"/);
  assert.notEqual(
    rendered,
    '<p class="letterpad-katex" data-latex="x^2 + y^2 = z^2"></p>'
  );

  const legacyHtml =
    '<p class="letterpad-katex" data-latex="x^2"><span class="legacy-render">keep this</span></p>';
  const legacy = parseFragment(legacyHtml);
  assert.equal(serialize(renderEmptyLatexNodes(legacy)), legacyHtml);
});

test("removes only empty known bogus placeholders and flags content-bearing placeholders", () => {
  const empty = '<p>before</p><span data-mce-bogus="all"></span><p>after</p>';
  assert.equal(
    normalizeLegacyImageHtml(empty).html,
    "<p>before</p><p>after</p>"
  );
  const content = '<p>before</p><span data-mce-bogus="all">keep me</span>';
  assert.equal(normalizeLegacyImageHtml(content).html, content);
  assert.equal(normalizeLegacyImageHtml(content).skipped.length, 1);
});

test("audits html and html_draft as candidates without printing or claiming schema verification", () => {
  const report = auditPosts([
    { id: "candidate", html_draft: "<p>safe</p>", html: "<p>safe</p>" },
    {
      id: "unsupported",
      html_draft: '<picture><source srcset="/x"><img src="/x"></picture>',
    },
  ]);
  assert.equal(
    report.schemaVerification,
    "not-performed; candidates require a real Tiptap round trip"
  );
  assert.equal(report.posts, 2);
  assert.equal(report.candidateFields, 2);
  assert.equal(report.unsupportedFields, 1);
  assert.deepEqual(report.unsupported[0], {
    id: "unsupported",
    field: "html_draft",
    reasons: ["Responsive picture sources are not represented by this editor"],
  });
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
      /would normalize, 1 image wrapper conversions/
    );
    assert.equal(readFileSync(file, "utf8"), html);
    assert.match(
      execFileSync(process.execPath, [command, "--write", file], {
        encoding: "utf8",
      }),
      /normalized, 1 image wrapper conversions/
    );
    assert.equal(
      readFileSync(file, "utf8"),
      '<img src="/photo.jpg" alt="Photo">'
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CLI writes code-only canonicalization even without image wrapper conversions", () => {
  const directory = mkdtempSync(join(tmpdir(), "letterpad-code-"));
  const file = join(directory, "post.html");
  const command = require.resolve("../scripts/normalize-legacy-image-html.cjs");
  const html =
    '<pre class="language-python"><code class="lang-javascript">  exact\n</code></pre>';
  try {
    writeFileSync(file, html);
    assert.match(
      execFileSync(process.execPath, [command, file], { encoding: "utf8" }),
      /would normalize, 0 image wrapper conversions/
    );
    assert.equal(readFileSync(file, "utf8"), html);
    execFileSync(process.execPath, [command, "--write", file], {
      encoding: "utf8",
    });
    assert.equal(
      readFileSync(file, "utf8"),
      '<pre><code class="language-python">  exact\n</code></pre>'
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("audit CLI never echoes invalid exported JSON content", () => {
  const directory = mkdtempSync(join(tmpdir(), "letterpad-audit-"));
  const file = join(directory, "invalid.json");
  const secretBody = "private article text must not leak";
  const command = require.resolve("../scripts/audit-legacy-post-json.cjs");
  try {
    writeFileSync(file, `{\n${secretBody}`);
    const result = spawnSync(process.execPath, [command, file], {
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(
      result.stderr,
      /Could not read a valid exported-post JSON file/
    );
    assert.doesNotMatch(result.stderr, new RegExp(secretBody));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
