const assert = require("node:assert/strict");
const Module = require("node:module");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { transformSync } = require("esbuild");
const { parseFragment } = require("parse5");
const { test } = require("node:test");

const sourcePath = join(__dirname, "../src/graphql/utils/imageAttributs.ts");
const compiled = transformSync(readFileSync(sourcePath, "utf8"), {
  loader: "ts",
  format: "cjs",
  target: "node18",
}).code;
const sourceModule = new Module(sourcePath, module);
sourceModule.filename = sourcePath;
sourceModule.paths = Module._nodeModulePaths(join(__dirname, ".."));
sourceModule._compile(compiled, sourcePath);
const { setResponsiveImages } = sourceModule.exports;

function images(html) {
  const found = [];
  const visit = (node) => {
    if (node.tagName === "img")
      found.push(
        Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
      );
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parseFragment(html));
  return found;
}

test("replaces legacy Cloudinary thumbnail srcset while preserving image layout", () => {
  const asset = "kwgsr0k7egmghip7xv7l.png";
  const input = `<p><img src="https://res.cloudinary.com/acct/image/upload/q_auto,f_auto,w_2000/v1/blog-images/${asset}" srcset="https://res.cloudinary.com/acct/image/upload/q_auto,f_auto,w_30/v1/blog-images/${asset}" style="float: left; margin: auto; width: 500px;" width="500" alt="Diagram"></p>`;
  const output = setResponsiveImages(input);
  const [img] = images(output);
  assert.match(img.srcset, /w_480\/v1\/blog-images/);
  assert.match(img.srcset, /w_2000\/v1\/blog-images/);
  assert.doesNotMatch(img.srcset, /w_30(?:\/|$)/);
  assert.equal(img.style, "float: left; margin: auto; width: 500px;");
  assert.equal(img.width, "500");
  assert.equal(img.alt, "Diagram");
  assert.equal(images(output).length, 1);
});

test("replaces legacy Unsplash 30px srcset without losing query data", () => {
  const input =
    '<img src="https://images.unsplash.com/photo-example?ixid=abc&amp;w=960" srcset="https://images.unsplash.com/photo-example?ixid=abc&amp;w=30" style="float: right; width: 460px">';
  const [img] = images(setResponsiveImages(input));
  assert.match(img.srcset, /w=480&auto=format/);
  assert.match(img.srcset, /w=2000&auto=format/);
  assert.doesNotMatch(img.srcset, /w=30(?:&|$)/);
  assert.equal(img.style, "float: right; width: 460px");
});

test("preserves author responsive candidates and single non-thumbnail srcset", () => {
  const candidates =
    "https://cdn.example/image-small.jpg 480w, https://cdn.example/image-large.jpg 1200w";
  const single = "https://cdn.example/custom-image.jpg";
  const input = `<img src="https://cdn.example/image.jpg" srcset="${candidates}"><img src="https://cdn.example/single.jpg" srcset="${single}">`;
  const result = images(setResponsiveImages(input));
  assert.equal(result[0].srcset, candidates);
  assert.equal(result[1].srcset, single);
  assert.equal(result[0].loading, undefined);
});
