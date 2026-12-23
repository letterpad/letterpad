const assert = require("node:assert/strict");
const Module = require("node:module");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { transformSync } = require("esbuild");
const { test } = require("node:test");

const stored = [];
const stubs = {
  multer: () => ({ any: () => (_req, _res, next) => next() }),
  "@/graphql/context": {
    getServerSession: async () => ({ user: { id: "author" } }),
  },
  "@/lib/storeMediaUpload": {
    storeMediaUpload: async (_authorId, { originalname }) => {
      if (originalname === "broken.png") throw new Error("bad header");
      stored.push(originalname);
      return { src: `/uploads/${originalname}`, error: null };
    },
  },
  "@/shared/logger": { __esModule: true, default: { error() {} } },
};
const sourcePath = join(__dirname, "../src/pages/api/uploadApi.ts");
const compiled = transformSync(readFileSync(sourcePath, "utf8"), {
  loader: "ts",
  format: "cjs",
  target: "node18",
}).code;
const route = new Module(sourcePath, module);
route.require = (id) => stubs[id];
route._compile(compiled, sourcePath);

test("rejects non-images with a readable error and stores the rest", async () => {
  const files = [
    { originalname: "clip.mp4", mimetype: "video/mp4" },
    { originalname: "broken.png", mimetype: "image/png" },
    { originalname: "logo.svg", mimetype: "image/svg+xml" },
  ];
  let body;
  await route.exports.default(
    { files },
    { json: (output) => (body = JSON.parse(JSON.stringify(output))) }
  );
  assert.deepEqual(stored, ["logo.svg"]);
  assert.deepEqual(
    body.map(({ src, error }) => [src, error]),
    [
      ["", '"clip.mp4" is not an image.'],
      ["", '"broken.png" could not be uploaded.'],
      ["/uploads/logo.svg", null],
    ]
  );
});
