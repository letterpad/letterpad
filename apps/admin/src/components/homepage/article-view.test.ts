import { prisma } from "@/lib/prisma";
import { incrementArticleView } from "@/lib/redis";

import { POST } from "@/app/api/article-view/route";

jest.mock("@/lib/prisma", () => ({
  prisma: { post: { findFirst: jest.fn() } },
}));
jest.mock("@/lib/redis", () => ({ incrementArticleView: jest.fn() }));
jest.mock("@/shared/getRootUrl", () => ({
  getRootUrl: () => "https://letterpad.app/",
}));

const findPost = jest.mocked(prisma.post.findFirst);
const increment = jest.mocked(incrementArticleView);
const originalSecret = process.env.LETTERPAD_SSO_SECRET;
beforeEach(() => {
  process.env.LETTERPAD_SSO_SECRET = "test-only-secret";
  findPost.mockReset().mockResolvedValue({
    id: "story",
    author: {
      username: "writer",
      domain: { name: "writer.example", mapped: true },
    },
  } as never);
  increment.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  if (originalSecret === undefined) delete process.env.LETTERPAD_SSO_SECRET;
  else process.env.LETTERPAD_SSO_SECRET = originalSecret;
});
function request(host = "writer.letterpad.app", token = "test-only-secret") {
  return new Request("https://letterpad.app/api/article-view", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ postId: "story", host }),
  });
}
it("counts a published public article for its own writer host or mapped domain", async () => {
  expect((await POST(request())).status).toBe(204);
  expect((await POST(request("writer.example"))).status).toBe(204);
  expect(increment.mock.calls).toEqual([["story"], ["story"]]);
  expect(findPost).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        id: "story",
        type: "post",
        status: "published",
        banned: false,
      }),
    })
  );
});
it("rejects unauthenticated, mismatched-host and unpublished requests without counting them", async () => {
  expect((await POST(request("writer.letterpad.app", "wrong"))).status).toBe(
    401
  );
  expect(
    (await POST(request("writer.letterpad.app.evil.example"))).status
  ).toBe(403);
  findPost.mockResolvedValueOnce(null);
  expect((await POST(request())).status).toBe(404);
  expect(increment).not.toHaveBeenCalled();
});
