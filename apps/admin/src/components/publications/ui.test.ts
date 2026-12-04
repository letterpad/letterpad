import React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

jest.mock("next/link", () => ({ __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) }));
let mockSearchParams = new URLSearchParams("");
let mockSessionStatus = "authenticated";
jest.mock("next-auth/react", () => ({ useSession: () => ({ status: mockSessionStatus }) }));
jest.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  useParams: () => ({ id: "pub-1" }),
}));
jest.mock("@/components/layouts/workspace-header", () => ({ WorkspacePageHeader: ({ children }) => React.createElement("div", null, children) }));
jest.mock("ui/dist/index.mjs", () => ({ AuthForm: (props) => React.createElement("auth-form", props) }), { virtual: true });

import PublicationsPage from "@/app/(protected)/publications/page";
import RegisterPage from "@/app/(public)/register/page";
import JoinPublicationPage from "@/app/(public)/join-publication/page";

type FetchResponse = { ok: boolean; json: () => Promise<any> };
const response = (body: unknown, ok = true): FetchResponse => ({ ok, json: async () => body });

const flush = async () => new Promise<void>((resolve) => setImmediate(resolve));
const textOf = (node: any) =>
  node.children.map((child) => typeof child === "string" ? child : textOf(child)).join("");

it("loads the publication list and activates the selected publication", async () => {
  const fetchMock = jest.fn().mockResolvedValue(response({
    publications: [
      { id: "pub-1", name: "Team Journal", slug: "team-journal", role: "owner" },
    ],
    activePublicationId: "",
  }));
  const originalFetch = global.fetch;
  const originalDocument = (global as any).document;
  const originalWindow = (global as any).window;
  (global as any).fetch = fetchMock;
  (global as any).document = { cookie: "" };
  (global as any).window = { location: { assign: jest.fn() } };
  let renderer!: ReactTestRenderer;
  try {
    await act(async () => { renderer = create(React.createElement(PublicationsPage)); await flush(); });
    expect(renderer!.root.findAllByType("p").map((node) => textOf(node))).toContain("/team-journal · owner");
    const switchButton = renderer!.root.findAllByType("button").find((button) => textOf(button) === "Switch");
    expect(switchButton).toBeDefined();
    act(() => switchButton!.props.onClick());
    expect((global as any).document.cookie).toBe("letterpad_publication=pub-1; Path=/; SameSite=Lax");
    expect((global as any).window.location.assign).toHaveBeenCalledWith("/posts");
  } finally {
    renderer?.unmount();
    global.fetch = originalFetch;
    if (originalDocument === undefined) delete (global as any).document; else (global as any).document = originalDocument;
    if (originalWindow === undefined) delete (global as any).window; else (global as any).window = originalWindow;
  }
});

it("shows a load error instead of the empty-membership state", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue(response({ error: "Please sign in." }, false));
  let renderer!: ReactTestRenderer;
  try {
    await act(async () => { renderer = create(React.createElement(PublicationsPage)); await flush(); });
    const text = renderer!.root.findAllByType("p").map((node) => textOf(node));
    expect(text).toContain("Please sign in.");
    expect(text).not.toContain("You are not a member of any publications yet.");
  } finally {
    renderer?.unmount();
    global.fetch = originalFetch;
  }
});

it("keeps an incoming invitation callback when a reader or publication choice is selected", () => {
  mockSearchParams = new URLSearchParams("callbackUrl=%2Fjoin-publication%3Ftoken%3Dabc");
  let renderer!: ReactTestRenderer;
  act(() => { renderer = create(React.createElement(RegisterPage)); });
  const choosePublication = renderer!.root.findAllByType("button").find((button) => textOf(button).includes("Create a publication"));
  act(() => choosePublication!.props.onClick());
  expect(renderer!.root.findByType("auth-form").props.callbackUrl).toBe("/join-publication?token=abc");
  const chooseReader = renderer!.root.findAllByType("button").find((button) => textOf(button).includes("Continue as a reader"));
  act(() => chooseReader!.props.onClick());
  expect(renderer!.root.findByType("auth-form").props.callbackUrl).toBe("/join-publication?token=abc");
  renderer!.unmount();
});


it("uses callbackUrl when sending an invited user to sign in", () => {
  mockSearchParams = new URLSearchParams("token=invite-token");
  mockSessionStatus = "unauthenticated";
  let renderer!: ReactTestRenderer;
  act(() => { renderer = create(React.createElement(JoinPublicationPage)); });
  const login = renderer!.root.findAllByType("a").find((link) => textOf(link).includes("Continue to sign in"));
  expect(login?.props.href).toBe("/login?callbackUrl=%2Fjoin-publication%3Ftoken%3Dinvite-token");
  renderer!.unmount();
  mockSessionStatus = "authenticated";
});


it("hides publication creation after the user already owns one", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue(response({
    publications: [{ id: "pub-1", name: "Team Journal", slug: "team-journal", role: "owner" }],
    activePublicationId: "pub-1",
  }));
  let renderer!: ReactTestRenderer;
  try {
    await act(async () => { renderer = create(React.createElement(PublicationsPage)); await flush(); });
    const text = renderer!.root.findAllByType("h2").map(textOf);
    expect(text).not.toContain("Create a publication");
    expect(renderer!.root.findAllByType("p").map(textOf)).toContain("You can own one publication. Manage its team from the publication list above.");
  } finally {
    renderer?.unmount();
    global.fetch = originalFetch;
  }
});
