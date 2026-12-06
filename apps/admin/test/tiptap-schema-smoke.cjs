const assert = require("node:assert/strict");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { writeFileSync } = require("node:fs");
const { buildSync } = require("esbuild");
const { chromium } = require("playwright");
const {
  normalizeLegacyHtml,
} = require("../src/app/(protected)/post/[postId]/_feature/components/tiptap/legacy-html-compatibility.cjs");

const appRoot = join(__dirname, "..");
const repoRoot = join(appRoot, "..", "..");
const tiptapDir = join(
  appRoot,
  "src/app/(protected)/post/[postId]/_feature/components/tiptap"
);
const entry = join(tmpdir(), "letterpad-tiptap-schema-smoke-entry.ts");
const bundle = join(tmpdir(), "letterpad-tiptap-schema-smoke.js");
const composerPath = join(tiptapDir, "composer.tsx");
writeFileSync(
  entry,
  `import React from "react"; import { createRoot } from "react-dom/client"; import { Editor } from "@tiptap/core"; import Composer from ${JSON.stringify(composerPath)}; import { extensions, comparableHtml } from ${JSON.stringify(join(tiptapDir, "extensions.ts"))}; let root:any; (window as any).makeEditor=(content:string)=>{const editor=new Editor({element:document.querySelector("#editor")!,extensions,content});return {html:()=>editor.getHTML(),json:()=>editor.getJSON(),compare:(html:string)=>comparableHtml(html),destroy:()=>editor.destroy()};}; (window as any).mountComposer=(text:string)=>{root=createRoot(document.querySelector("#composer")!); (window as any).composerProbe={changes:[],unsupported:[]}; root.render(React.createElement(Composer,{text,strict:true,onChange:(html:string)=>(window as any).composerProbe.changes.push(html),onUnsupported:(reasons:string[])=>(window as any).composerProbe.unsupported.push(reasons)}));}; (window as any).unmountComposer=()=>root?.unmount();`
);
buildSync({
  entryPoints: [entry],
  bundle: true,
  format: "iife",
  platform: "browser",
  jsx: "automatic",
  nodePaths: [join(repoRoot, "node_modules")],
  loader: { ".css": "empty" },
  outfile: bundle,
});

const fixtures = [
  `plain root text <em>with <strong>nested marks</strong></em> and exact spacing`,
  `<p>before</p> <strong>inline</strong> <em>marks</em> <p>after</p><blockquote>\n<p>formatted quote</p>\n</blockquote>\n<ul>\n<li>formatted list</li>\n</ul>`,
  `<h2 id="intro"><em><strong>Bold</strong></em> <u>underlined</u> <del>deleted</del></h2><p><em>a<strong>b</strong>c</em> <strike>old</strike></p><blockquote>quote <a href="https://example.com" title="Source">quoted</a></blockquote><ol start="3"><li>First<ul><li>Nested</li></ul></li></ol><ul><li>one</li><li>two</li></ul><pre class="language-python"><code class="lang-javascript">  one\n\ttwo\n</code></pre>`,
  `<figure class="image" contenteditable="false"><img src="https://images.example.test/photo?x=1&amp;y=2" alt="A tree" title="Tree" width="960" height="640" loading="lazy" srcset="https://images.example.test/photo?w=480 480w" sizes="100vw" data-mce-selected="1"><figcaption contenteditable="true">Photo <strong>credit</strong> <a href="https://example.test/credit">link</a></figcaption></figure><p class="letterpad-katex" data-latex="x^2 + y^2 = z^2"></p><nav data-letterpad-contents="" aria-label="Table of contents"><ul><li><p><a href="#intro">Intro</a></p></li></ul></nav>`,
  `<div data-youtube-video><iframe src="https://www.youtube.com/embed/abc123?start=30&amp;rel=1" width="640" height="360" allowfullscreen frameborder="0"></iframe></div>`,
];

(async () => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.setContent(
      "<!doctype html><html><body><div id=editor></div><div id=composer></div></body></html>"
    );
    await page.addStyleTag({ path: join(tiptapDir, "composer.css") });
    await page.addScriptTag({ path: bundle });
    const results = [];
    for (const html of fixtures) {
      const source = normalizeLegacyHtml(html);
      assert.deepEqual(
        source.skipped,
        [],
        `source fixture should be a candidate: ${source.skipped.map((x) => x.reason).join(", ")}`
      );
      const result = await page.evaluate((content) => {
        const editor = window.makeEditor(content);
        const output = editor.html();
        const json = editor.json();
        editor.destroy();
        return { output, json };
      }, source.html);
      const normalizedOutput = normalizeLegacyHtml(result.output);
      assert.deepEqual(
        normalizedOutput.skipped,
        [],
        `serialized fixture should be supported: ${normalizedOutput.skipped.map((x) => x.reason).join(", ")} (${result.output})`
      );
      const equal = await page.evaluate(
        ({ a, b }) => {
          const editor = window.makeEditor("");
          const same = editor.compare(a) === editor.compare(b);
          editor.destroy();
          return same;
        },
        { a: source.html, b: normalizedOutput.html }
      );
      assert.ok(
        equal,
        `strict comparable mismatch\nsource: ${source.html}\noutput: ${normalizedOutput.html}`
      );
      results.push({
        html: normalizedOutput.html,
        nodes: result.json.content?.map((node) => node.type),
      });
    }
    const negativeChecks = await page.evaluate(() => {
      const editor = window.makeEditor("");
      const pairs = [
        ["<p><strong>x</strong></p>", "<p>x</p>"],
        ['<p><a href="/one">x</a></p>', '<p><a href="/two">x</a></p>'],
        [
          '<p><a href="/same">x</a></p>',
          '<p><a href="/same" target="_blank">x</a></p>',
        ],
        ["<p><br></p>", "<p>br</p>"],
        ["<p>one two</p>", "<p>one  two</p>"],
        ["<p>one</p>", "<p>one two</p>"],
        ["<pre><code>a b</code></pre>", "<pre><code>a  b</code></pre>"],
        ['<img src="/one">', '<img src="/two">'],
      ];
      const result = pairs.map(
        ([a, b]) => editor.compare(a) !== editor.compare(b)
      );
      editor.destroy();
      return result;
    });
    assert.deepEqual(
      negativeChecks,
      [true, true, true, true, true, true, true, true],
      "comparator must detect lost marks, links, breaks, code whitespace, and image URLs"
    );
    await page.evaluate(() => window.mountComposer("<p>hello</p>"));
    await page.waitForTimeout(300);
    assert.deepEqual(
      pageErrors,
      [],
      `Composer mount threw: ${pageErrors.join("; ")}`
    );
    const mounted = await page.evaluate(() => window.composerProbe);
    assert.deepEqual(
      mounted,
      { changes: [], unsupported: [] },
      "safe editor mount must not save unchanged source"
    );
    const editor = page.locator("#composer [contenteditable=true]").first();
    await editor.click();
    await editor.press("End");
    await editor.pressSequentially("!");
    await page.waitForFunction(() => window.composerProbe.changes.length > 0);
    await page.evaluate(() => window.unmountComposer());

    const code = "const answer = 42;\n  exact spacing  ";
    await page.evaluate(
      (text) =>
        window.mountComposer(
          `<pre><code class="language-javascript">${text}</code></pre>`
        ),
      code
    );
    await page.waitForFunction(() =>
      document.querySelector('[aria-label="Code block language"]')
    );
    assert.equal(
      await page.locator('[aria-label="Code block language"]').inputValue(),
      "javascript"
    );
    assert.equal(
      await page.locator(".lp-code-block .lp-code-content").innerText(),
      code,
      "rendered highlighting must retain exact code text"
    );
    assert.ok(
      (await page.locator(".lp-code-block .hljs-keyword").count()) > 0,
      "JavaScript keywords should receive syntax highlighting"
    );
    assert.deepEqual(
      await page.evaluate(() => window.composerProbe),
      { changes: [], unsupported: [] },
      "highlighting legacy code on mount must not rewrite its HTML"
    );
    await page
      .locator('[aria-label="Code block language"]')
      .selectOption("python");
    await page.waitForFunction(() => window.composerProbe.changes.length > 0);
    const changedCode = await page.evaluate(() =>
      window.composerProbe.changes.at(-1)
    );
    assert.match(changedCode, /language-python/);
    assert.match(changedCode, /const answer = 42;\n  exact spacing  /);
    assert.doesNotMatch(changedCode, /hljs-|lp-code-toolbar/);
    await page.evaluate(() => window.unmountComposer());

    await page.evaluate(() => window.mountComposer("<p>insert here</p>"));
    await page.evaluate(() =>
      document.querySelector('[aria-label="Insert block"]').click()
    );
    await page.getByRole("button", { name: "Code block" }).click();
    await page
      .getByRole("combobox", { name: "Code block language" })
      .selectOption("typescript");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForFunction(() => window.composerProbe.changes.length > 0);
    const insertedCode = await page.evaluate(() =>
      window.composerProbe.changes.at(-1)
    );
    assert.match(insertedCode, /language-typescript/);
    await page.evaluate(() => window.unmountComposer());

    await page.evaluate(() =>
      window.mountComposer('<video controls src="/video.mp4"></video>')
    );
    await page.waitForFunction(
      () => window.composerProbe.unsupported.length > 0
    );
    const fallback = await page.evaluate(() => window.composerProbe);
    assert.deepEqual(
      fallback.changes,
      [],
      "unsupported source fallback must not save on mount"
    );
    await page.evaluate(() => window.unmountComposer());
    results.push({
      mountedEditorNoChange: true,
      editedCallback: true,
      unsupportedFallbackNoChange: true,
    });
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
