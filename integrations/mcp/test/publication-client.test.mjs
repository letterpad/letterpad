import assert from "node:assert/strict";
import test from "node:test";

import { createLetterpadMcpClient } from "../../../packages/sdk/mcp.mjs";

function captureFetch(t) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const requestUrl = new URL(url);
    const body = init.body;
    const bodyJson =
      init.method === "POST" && typeof body === "string"
        ? JSON.parse(body)
        : null;
    requests.push({
      method: init.method ?? "GET",
      operation: requestUrl.searchParams.get("op") ?? bodyJson?.op ?? null,
      authorization: init.headers.authorization,
      publicationId: init.headers["x-publication-id"],
      body,
    });
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    };
  });
  return requests;
}

test("selected publication is sent on private reads, writes, and file uploads", async (t) => {
  const requests = captureFetch(t);
  const client = createLetterpadMcpClient(
    "https://letterpad.app/api/mcp-data",
    "Bearer fixture-token",
    "pub-fixture_1",
  );
  await client.listMyPosts({ limit: 1 });
  await client.updateDraft({ id: "draft-1", title: "Updated" });
  await client.uploadImageFile("cover.png", Buffer.from("image bytes"));

  assert.deepEqual(
    requests.map(({ method, operation, publicationId }) => ({
      method,
      operation,
      publicationId,
    })),
    [
      {
        method: "GET",
        operation: "list-my-posts",
        publicationId: "pub-fixture_1",
      },
      {
        method: "POST",
        operation: "update",
        publicationId: "pub-fixture_1",
      },
      { method: "PUT", operation: null, publicationId: "pub-fixture_1" },
    ],
  );
  assert.ok(
    requests.every(
      (request) => request.authorization === "Bearer fixture-token",
    ),
  );
});

test("omitting publication selection keeps the existing private headers unchanged", async (t) => {
  const requests = captureFetch(t);
  await createLetterpadMcpClient(
    "https://letterpad.app/api/mcp-data",
    "Bearer fixture-token",
  ).getMyProfile();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].authorization, "Bearer fixture-token");
  assert.equal(requests[0].publicationId, undefined);
});

test("unsafe publication IDs are rejected without trimming or fallback", () => {
  for (const id of [" pub-1", "pub-1 ", "pub/1", "", "a".repeat(101), null]) {
    assert.throws(
      () =>
        createLetterpadMcpClient(
          "https://letterpad.app/api/mcp-data",
          "Bearer fixture-token",
          id,
        ),
      /Publication ID/,
    );
  }
});
