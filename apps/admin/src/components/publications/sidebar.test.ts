import React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

jest.mock("dayjs", () => ({ __esModule: true, default: () => ({ diff: () => 0 }) }));
jest.mock("letterpad-graphql/hooks", () => ({ useHomeQueryQuery: () => [{}] }), { virtual: true });
jest.mock("next/navigation", () => ({ usePathname: () => "/posts" }));
jest.mock("next-auth/react", () => ({ signOut: jest.fn() }));
jest.mock("react-icons/fi", () => new Proxy({}, { get: () => "span" }));
jest.mock("ui/dist/index.mjs", () => ({ Button: "button" }), { virtual: true });
jest.mock("@/hooks/useIsPaidMember", () => ({ useMembershipDetails: () => null }));
jest.mock("@/track", () => ({ track: jest.fn(), EventAction: {}, EventCategory: {}, EventLabel: {} }));
jest.mock("@/utils/type-guards", () => ({ isAuthor: () => false, isSettings: () => false, isStats: () => false }));
jest.mock("@/components/sidebar/brand", () => ({ Brand: () => null }));
jest.mock("@/app/(protected)/membership/checkout", () => ({ checkout: jest.fn() }));
jest.mock("next/link", () => ({ __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) }));

import { Sidebar } from "@/components/sidebar/sidebar";

type PublicationRole = "owner" | "writer" | null;
const flush = async () => new Promise<void>((resolve) => setImmediate(resolve));
const textOf = (node: any): string => node.children.map((child) => typeof child === "string" ? child : textOf(child)).join("");

async function renderSidebar(role: PublicationRole) {
  const publications = role ? [{ id: "pub-1", name: "Team Journal", slug: "team-journal", role }] : [];
  const originalFetch = global.fetch;
  global.fetch = jest.fn((input: RequestInfo | URL) => Promise.resolve({
    ok: true,
    json: async () => String(input) === "/api/publications"
      ? { publications, activePublicationId: role ? "pub-1" : null }
      : {},
  } as Response));
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(React.createElement(Sidebar)); await flush(); });
  global.fetch = originalFetch;
  return renderer!;
}

const linksByHref = (renderer: ReactTestRenderer) =>
  Object.fromEntries(renderer.root.findAllByType("a").map((link) => [link.props.href, textOf(link)]));

it("shows the complete workspace navigation to owners", async () => {
  const renderer = await renderSidebar("owner");
  const links = linksByHref(renderer);
  expect(links["/posts"]).toBe("Posts");
  expect(links["/creatives"]).toBe("Creatives");
  expect(links["/themes"]).toBe("Themes");
  expect(links["/domain-mapping"]).toBe("Domain Mapping");
  expect(links["/settings"]).toBe("Settings");
  expect(links["/subscribers"]).toBe("Subscribers");
  const options = renderer.root.findAllByType("option").map(textOf);
  expect(options).toContain("Team Journal");
  expect(options).not.toContain("Personal workspace");
  renderer.unmount();
});

it("hides owner-only sections from writers", async () => {
  const renderer = await renderSidebar("writer");
  const links = linksByHref(renderer);
  expect(links["/posts"]).toBe("Posts");
  for (const href of ["/creatives", "/themes", "/domain-mapping", "/settings", "/subscribers", "/analytics"]) {
    expect(links[href]).toBeUndefined();
  }
  expect(links["/publications"]).toBe("Manage publications");
  renderer.unmount();
});

it("limits readers without publication membership to account and publication links", async () => {
  const renderer = await renderSidebar(null);
  const links = linksByHref(renderer);
  expect(Object.keys(links).sort()).toEqual(["/membership", "/profile", "/publications"]);
  renderer.unmount();
});
